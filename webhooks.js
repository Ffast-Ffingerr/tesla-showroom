const express = require('express');
const { withTransaction } = require('../config/db');
const { stripe, verifyPayPalWebhook } = require('../services/paymentService');
const { sendTransactionalEmail } = require('../services/emailService');
const env = require('../config/env');

const router = express.Router();

async function finalizePaymentSuccess(client, providerIntentId, chargeId, methodBrand) {
  const { rows: payRows } = await client.query(
    `UPDATE payments
     SET status = 'succeeded', provider_charge_id = COALESCE($2, provider_charge_id), method_brand = COALESCE($3, method_brand), updated_at = NOW()
     WHERE provider_intent_id = $1 AND status <> 'succeeded'
     RETURNING *`,
    [providerIntentId, chargeId, methodBrand]
  );
  const pay = payRows[0];
  if (!pay) return;

  if (pay.order_id) {
    const { rows: ord } = await client.query(
      "UPDATE orders SET status = 'paid', updated_at = NOW() WHERE id = $1 RETURNING *",
      [pay.order_id]
    );
    const order = ord[0];
    if (order) {
      if (order.user_id) {
        await client.query(
          `INSERT INTO notifications (user_id, event_type, title, message, reference_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            order.user_id,
            order.order_kind === 'vehicle' ? 'vehicle_order_confirmed' : 'accessory_order_confirmed',
            'Order Confirmed',
            `Payment verified for order ${order.order_number}.`,
            order.order_number,
          ]
        );
      }
      await sendTransactionalEmail({
        to: order.customer_email,
        subject: `Order Confirmed — ${order.order_number}`,
        text: `Thank you. Payment for order ${order.order_number} has been confirmed.`,
        html: `<p>Thank you. Payment for order <strong>${order.order_number}</strong> has been confirmed.</p>`,
      });
    }
  } else if (pay.appointment_id) {
    const { rows: apt } = await client.query(
      "UPDATE appointments SET status = 'confirmed', updated_at = NOW() WHERE id = $1 RETURNING *",
      [pay.appointment_id]
    );
    const booking = apt[0];
    if (booking) {
      if (booking.user_id) {
        await client.query(
          `INSERT INTO notifications (user_id, event_type, title, message, reference_id)
           VALUES ($1, 'appointment_confirmed', 'Appointment Confirmed', $2, $3)`,
          [booking.user_id, `Showroom appointment ${booking.booking_ref} confirmed.`, booking.booking_ref]
        );
      }
      await sendTransactionalEmail({
        to: booking.customer_email,
        subject: `Showroom Appointment Confirmed — ${booking.booking_ref}`,
        text: `Your appointment ${booking.booking_ref} is confirmed. Note: appointments do not constitute a vehicle purchase.`,
        html: `<p>Your showroom appointment <strong>${booking.booking_ref}</strong> is confirmed. Note: appointments do not constitute a completed vehicle purchase.</p>`,
      });
    }
  }
}

router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe || !env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).send('Stripe webhook secret not configured.');
  }
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    await withTransaction(async (client) => {
      const insertEvt = await client.query(
        `INSERT INTO webhook_events (provider, external_event_id, event_type, status, payload)
         VALUES ('stripe', $1, $2, 'processing', $3)
         ON CONFLICT (provider, external_event_id) DO NOTHING
         RETURNING id`,
        [event.id, event.type, JSON.stringify(event)]
      );
      if (insertEvt.rowCount === 0) return;

      if (event.type === 'payment_intent.succeeded') {
        const pi = event.data.object;
        await finalizePaymentSuccess(client, pi.id, pi.latest_charge || null, pi.payment_method_types?.[0] || 'card');
      } else if (event.type === 'payment_intent.payment_failed') {
        await client.query("UPDATE payments SET status = 'failed', updated_at = NOW() WHERE provider_intent_id = $1", [event.data.object.id]);
      } else if (event.type === 'charge.refunded') {
        const charge = event.data.object;
        await client.query(
          "UPDATE payments SET status = 'refunded', refunded_cents = $1, updated_at = NOW() WHERE provider_intent_id = $2",
          [charge.amount_refunded, charge.payment_intent]
        );
      }

      await client.query("UPDATE webhook_events SET status = 'processed' WHERE id = $1", [insertEvt.rows[0].id]);
    });
    return res.json({ received: true });
  } catch (err) {
    console.error('Stripe webhook processing error:', err);
    return res.status(500).send('Webhook handler error');
  }
});

router.post('/paypal', express.raw({ type: 'application/json' }), async (req, res) => {
  const rawBody = req.body.toString('utf8');
  try {
    const valid = await verifyPayPalWebhook(req.headers, rawBody);
    if (!valid) return res.status(400).send('Invalid PayPal signature');

    const event = JSON.parse(rawBody);
    await withTransaction(async (client) => {
      const insertEvt = await client.query(
        `INSERT INTO webhook_events (provider, external_event_id, event_type, status, payload)
         VALUES ('paypal', $1, $2, 'processing', $3)
         ON CONFLICT (provider, external_event_id) DO NOTHING
         RETURNING id`,
        [event.id, event.event_type, rawBody]
      );
      if (insertEvt.rowCount === 0) return;

      if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
        const orderId = event.resource?.supplementary_data?.related_ids?.order_id;
        if (orderId) {
          await finalizePaymentSuccess(client, orderId, event.resource.id, 'paypal');
        }
      } else if (event.event_type === 'PAYMENT.CAPTURE.REFUNDED') {
        await client.query(
          "UPDATE payments SET status = 'refunded', updated_at = NOW() WHERE provider_charge_id = $1",
          [event.resource?.id]
        );
      }
      await client.query("UPDATE webhook_events SET status = 'processed' WHERE id = $1", [insertEvt.rows[0].id]);
    });
    return res.status(200).json({ received: true });
  } catch (err) {
    console.error('PayPal webhook error:', err);
    return res.status(500).send('PayPal webhook error');
  }
});

module.exports = router;
