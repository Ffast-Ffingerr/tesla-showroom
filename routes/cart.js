const express = require('express');
const { z } = require('zod');
const { pool } = require('../config/db');
const { calculateCartSummary } = require('../services/pricingEngine');

const router = express.Router();

async function resolveCart(req) {
  const sessionToken = req.sessionID;
  if (req.user) {
    const existing = await pool.query('SELECT * FROM shopping_carts WHERE user_id = $1 LIMIT 1', [req.user.id]);
    if (existing.rows[0]) return existing.rows[0];
  }
  const bySess = await pool.query('SELECT * FROM shopping_carts WHERE session_token = $1 LIMIT 1', [sessionToken]);
  if (bySess.rows[0]) {
    if (req.user && !bySess.rows[0].user_id) {
      await pool.query('UPDATE shopping_carts SET user_id = $1 WHERE id = $2', [req.user.id, bySess.rows[0].id]);
    }
    return bySess.rows[0];
  }
  const { rows } = await pool.query(
    'INSERT INTO shopping_carts (user_id, session_token) VALUES ($1, $2) RETURNING *',
    [req.user ? req.user.id : null, sessionToken]
  );
  return rows[0];
}

router.get('/', async (req, res, next) => {
  try {
    const cart = await resolveCart(req);
    const summary = await calculateCartSummary(cart.id, {
      promoCode: req.query.promoCode || cart.promo_code,
      vehicleDeliveryMethod: req.query.vehicleDeliveryMethod || 'showroom_collection',
      accessoryShippingMethod: req.query.accessoryShippingMethod || 'standard_parcel',
      countryCode: req.query.countryCode || (req.user && req.user.country_code) || 'US',
    });
    res.json({ cartId: cart.id, promoCode: cart.promo_code, ...summary });
  } catch (err) {
    next(err);
  }
});

router.post('/items', async (req, res, next) => {
  try {
    const body = z.object({
      itemType: z.enum(['vehicle', 'accessory']),
      vehicleId: z.string().uuid().optional(),
      inventoryId: z.string().uuid().optional(),
      accessoryId: z.string().uuid().optional(),
      selectedOptions: z.record(z.string()).optional(),
      variationLabel: z.string().max(120).optional(),
      quantity: z.number().int().min(1).max(20).default(1),
    }).parse(req.body);

    const cart = await resolveCart(req);
    const fulfillmentGroup = body.itemType === 'vehicle' ? 'vehicle_delivery' : 'parcel_shipping';

    if (body.itemType === 'accessory') {
      const { rows: acc } = await pool.query('SELECT stock_qty FROM accessories WHERE id = $1 AND is_published = true', [body.accessoryId]);
      if (!acc[0]) return res.status(404).json({ error: 'Accessory not found.' });
      if (acc[0].stock_qty < body.quantity) return res.status(400).json({ error: 'Insufficient accessory stock.' });
    } else {
      const { rows: veh } = await pool.query('SELECT id FROM vehicles WHERE id = $1 AND is_published = true', [body.vehicleId]);
      if (!veh[0]) return res.status(404).json({ error: 'Vehicle not found.' });
    }

    await pool.query(
      `INSERT INTO cart_items (cart_id, item_type, vehicle_id, inventory_id, accessory_id, selected_options, variation_label, quantity, fulfillment_group)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        cart.id,
        body.itemType,
        body.vehicleId || null,
        body.inventoryId || null,
        body.accessoryId || null,
        JSON.stringify(body.selectedOptions || {}),
        body.variationLabel || null,
        body.quantity,
        fulfillmentGroup,
      ]
    );
    const summary = await calculateCartSummary(cart.id, { promoCode: cart.promo_code });
    return res.status(201).json(summary);
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.errors });
    return next(err);
  }
});

router.patch('/items/:itemId', async (req, res, next) => {
  try {
    const { quantity } = z.object({ quantity: z.number().int().min(1).max(20) }).parse(req.body);
    const cart = await resolveCart(req);
    await pool.query('UPDATE cart_items SET quantity = $1 WHERE id = $2 AND cart_id = $3', [quantity, req.params.itemId, cart.id]);
    const summary = await calculateCartSummary(cart.id, { promoCode: cart.promo_code });
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

router.delete('/items/:itemId', async (req, res, next) => {
  try {
    const cart = await resolveCart(req);
    await pool.query('DELETE FROM cart_items WHERE id = $1 AND cart_id = $2', [req.params.itemId, cart.id]);
    const summary = await calculateCartSummary(cart.id, { promoCode: cart.promo_code });
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

router.post('/promo', async (req, res, next) => {
  try {
    const { promoCode } = z.object({ promoCode: z.string().max(40).nullable() }).parse(req.body);
    const cart = await resolveCart(req);
    await pool.query('UPDATE shopping_carts SET promo_code = $1, updated_at = NOW() WHERE id = $2', [promoCode, cart.id]);
    const summary = await calculateCartSummary(cart.id, { promoCode });
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

module.exports = { router, resolveCart };
