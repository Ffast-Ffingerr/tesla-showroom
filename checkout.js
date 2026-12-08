const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { withTransaction } = require('../config/db');
const { resolveCart } = require('./cart');
const { calculateCartSummary } = require('../services/pricingEngine');
const { convertFromUsdCents } = require('../services/fxService');
const { createStripePaymentIntent, createPayPalOrder, capturePayPalOrder } = require('../services/paymentService');
const env = require('../config/env');

const router = express.Router();

const addressSchema = z.object({
  fullName: z.string().min(2).max(120),
  line1: z.string().min(3).max(200),
  line2: z.string().max(200).optional(),
  city: z.string().min(2).max(100),
  stateRegion: z.string().min(1).max(100),
  postalCode: z.string().min(2).max(30),
  countryCode: z.string().length(2),
});

router.post('/create-order', async (req, res, next) => {
  try {
    const body = z.object({
      customerEmail: z.string().email(),
      customerPhone: z.string().min(5).max(30),
      currency: z.string().length(3).default('USD'),
      paymentProvider: z.enum(['stripe', 'paypal']),
      promoCode: z.string().max(40).optional(),
      vehicleDeliveryMethod: z.enum(['home_delivery', 'business_delivery', 'showroom_collection']).default('showroom_collection'),
      accessoryShippingMethod: z.enum(['standard_parcel', 'express_parcel']).default('standard_parcel'),
      vehicleDeliveryAddress: addressSchema.optional(),
      shippingAddress: addressSchema.optional(),
      payDepositOnly: z.boolean().default(false),
    }).parse(req.body);

    const cart = await resolveCart(req);

    const result = await withTransaction(async (client) => {
      const country = (body.vehicleDeliveryAddress && body.vehicleDeliveryAddress.countryCode)
        || (body.shippingAddress && body.shippingAddress.countryCode)
        || 'US';

      const summary = await calculateCartSummary(cart.id, {
        promoCode: body.promoCode || cart.promo_code,
        vehicleDeliveryMethod: body.vehicleDeliveryMethod,
        accessoryShippingMethod: body.accessoryShippingMethod,
        countryCode: country,
      }, client);

      if (summary.items.length === 0) {
        throw Object.assign(new Error('Your shopping cart is empty.'), { status: 400 });
      }

      const orderKind = summary.hasVehicles && summary.hasAccessories
        ? 'combined'
        : summary.hasVehicles ? 'vehicle' : 'accessory';

      const fxSub = await convertFromUsdCents(summary.subtotalCents, body.currency);
      const fxDisc = await convertFromUsdCents(summary.discountCents, body.currency);
      const fxDel = await convertFromUsdCents(summary.deliveryFeeCents, body.currency);
      const fxTax = await convertFromUsdCents(summary.taxCents, body.currency);
      const totalConverted = Math.max(0, fxSub.amountCents - fxDisc.amountCents) + fxDel.amountCents + fxTax.amountCents;

      const isDeposit = orderKind === 'vehicle' && body.payDepositOnly && env.VEHICLE_DEPOSIT_MODE === 'true';
      const dueNowConverted = isDeposit
        ? (await convertFromUsdCents(env.VEHICLE_DEPOSIT_CENTS, body.currency)).amountCents
        : totalConverted;

      const orderNumber = `TSL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const { rows: orderRows } = await client.query(
        `INSERT INTO orders (
           order_number, user_id, order_kind, status, currency, fx_rate_from_usd,
           subtotal_cents, discount_cents, delivery_fee_cents, tax_cents, total_cents, amount_due_now_cents,
           is_deposit_order, customer_email, customer_phone, shipping_address, vehicle_delivery_address
         )
         VALUES ($1,$2,$3,'pending_payment',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         RETURNING *`,
        [
          orderNumber, req.user ? req.user.id : null, orderKind, fxSub.currency, fxSub.rate,
          fxSub.amountCents, fxDisc.amountCents, fxDel.amountCents, fxTax.amountCents, totalConverted, dueNowConverted,
          isDeposit, body.customerEmail.toLowerCase(), body.customerPhone,
          body.shippingAddress ? JSON.stringify(body.shippingAddress) : null,
          body.vehicleDeliveryAddress ? JSON.stringify(body.vehicleDeliveryAddress) : null,
        ]
      );
      const order = orderRows[0];

      const { rows: rawCartItems } = await client.query('SELECT * FROM cart_items WHERE cart_id = $1 ORDER BY created_at ASC', [cart.id]);

      for (let idx = 0; idx < summary.items.length; idx++) {
        const item = summary.items[idx];
        const raw = rawCartItems[idx] || {};
        await client.query(
          `INSERT INTO order_items (
             order_id, item_type, vehicle_id, inventory_id, accessory_id, title, configuration_snapshot,
             quantity, unit_price_cents, discount_cents, line_total_cents, fulfillment_group
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            order.id, item.itemType, raw.vehicle_id || null, raw.inventory_id || null, raw.accessory_id || null,
            item.title, JSON.stringify(item.selectedOptions || { variation: item.variationLabel, vin: item.vin }),
            item.quantity,
            Math.round(item.unitPriceCents * fxSub.rate),
            Math.round(item.discountCents * fxSub.rate),
            Math.round(item.lineTotalCents * fxSub.rate),
            item.fulfillmentGroup,
          ]
        );
      }

      if (summary.hasVehicles) {
        await client.query(
          `INSERT INTO deliveries (order_id, fulfillment_group, delivery_method, estimated_window, destination_json, fee_cents)
           VALUES ($1, 'vehicle_delivery', $2, 'Pending carrier dispatch confirmation', $3, $4)`,
          [order.id, body.vehicleDeliveryMethod, JSON.stringify(body.vehicleDeliveryAddress || { collection: 'Showroom' }), Math.round(summary.vehicleDeliveryFeeCents * fxSub.rate)]
        );
      }
      if (summary.hasAccessories) {
        await client.query(
          `INSERT INTO deliveries (order_id, fulfillment_group, delivery_method, estimated_window, destination_json, fee_cents)
           VALUES ($1, 'parcel_shipping', $2, 'Pending warehouse dispatch', $3, $4)`,
          [order.id, body.accessoryShippingMethod, JSON.stringify(body.shippingAddress || {}), Math.round(summary.accessoryShippingFeeCents * fxSub.rate)]
        );
      }

      let paymentPayload;
      if (body.paymentProvider === 'stripe') {
        const pi = await createStripePaymentIntent({
          amountCents: dueNowConverted,
          currency: fxSub.currency,
          metadata: { kind: 'order', orderId: order.id, orderNumber },
          idempotencyKey: `ord-${order.id}`,
        });
        await client.query(
          `INSERT INTO payments (order_id, provider, provider_intent_id, currency, amount_cents, status)
           VALUES ($1, 'stripe', $2, $3, $4, 'requires_payment')`,
          [order.id, pi.id, fxSub.currency, dueNowConverted]
        );
        paymentPayload = { provider: 'stripe', clientSecret: pi.client_secret, paymentIntentId: pi.id };
      } else {
        const pp = await createPayPalOrder({
          amountCents: dueNowConverted,
          currency: fxSub.currency,
          referenceId: orderNumber,
          description: `Order ${orderNumber}`,
          idempotencyKey: `ord-pp-${order.id}`,
        });
        await client.query(
          `INSERT INTO payments (order_id, provider, provider_intent_id, currency, amount_cents, status)
           VALUES ($1, 'paypal', $2, $3, $4, 'requires_payment')`,
          [order.id, pp.id, fxSub.currency, dueNowConverted]
        );
        paymentPayload = { provider: 'paypal', paypalOrderId: pp.id };
      }

      return { order, payment: paymentPayload };
    });

    return res.status(201).json(result);
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.errors });
    if (err.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

router.post('/paypal/capture/:paypalOrderId', async (req, res, next) => {
  try {
    const captureResult = await capturePayPalOrder(req.params.paypalOrderId);
    if (captureResult.status === 'COMPLETED') {
      const cap = captureResult.purchaseUnits?.[0]?.payments?.captures?.[0];
      await withTransaction(async (client) => {
        const { rows: payRows } = await client.query(
          `UPDATE payments SET status = 'succeeded', provider_charge_id = $1, method_brand = 'paypal', updated_at = NOW()
           WHERE provider_intent_id = $2 RETURNING *`,
          [cap ? cap.id : null, req.params.paypalOrderId]
        );
        const pay = payRows[0];
        if (pay && pay.order_id) {
          await client.query("UPDATE orders SET status = 'paid', updated_at = NOW() WHERE id = $1", [pay.order_id]);
        } else if (pay && pay.appointment_id) {
          await client.query("UPDATE appointments SET status = 'confirmed', updated_at = NOW() WHERE id = $1", [pay.appointment_id]);
        }
      });
    }
    res.json({ status: captureResult.status, captureResult });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
