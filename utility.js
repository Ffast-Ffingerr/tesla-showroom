const express = require('express');
const { z } = require('zod');
const { pool } = require('../config/db');
const { getRates } = require('../services/fxService');
const env = require('../config/env');

const router = express.Router();

router.get('/config/public', (_req, res) => {
  res.json({
    stripePublishableKey: env.STRIPE_PUBLISHABLE_KEY,
    paypalClientId: env.PAYPAL_CLIENT_ID,
    paypalEnv: env.PAYPAL_ENV,
    googleMapsApiKey: env.GOOGLE_MAPS_API_KEY,
    vehicleDepositMode: env.VEHICLE_DEPOSIT_MODE === 'true',
  });
});

router.get('/fx/rates', async (_req, res, next) => {
  try {
    const data = await getRates();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/tracking/:orderNumber', async (req, res, next) => {
  try {
    const email = String(req.query.email || '').toLowerCase();
    const { rows } = await pool.query(
      `SELECT o.order_number, o.order_kind, o.status, o.currency, o.total_cents, o.created_at,
              COALESCE(json_agg(d.*) FILTER (WHERE d.id IS NOT NULL), '[]') AS deliveries
       FROM orders o
       LEFT JOIN deliveries d ON d.order_id = o.id
       WHERE o.order_number = $1 AND LOWER(o.customer_email) = $2
       GROUP BY o.id`,
      [req.params.orderNumber, email]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Order not found for provided reference and email.' });
    res.json({ tracking: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/enquiries', async (req, res, next) => {
  try {
    const data = z.object({
      name: z.string().min(2).max(120),
      email: z.string().email(),
      phone: z.string().max(30).optional(),
      topic: z.string().min(2).max(120),
      message: z.string().min(5).max(4000),
    }).parse(req.body);

    const { rows } = await pool.query(
      `INSERT INTO customer_enquiries (user_id, name, email, phone, topic, message)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, status, created_at`,
      [req.user ? req.user.id : null, data.name, data.email.toLowerCase(), data.phone || null, data.topic, data.message]
    );
    res.status(201).json({ enquiry: rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
