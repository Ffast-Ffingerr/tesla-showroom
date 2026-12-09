const express = require('express');
const { z } = require('zod');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.patch('/profile', async (req, res, next) => {
  try {
    const data = z.object({
      firstName: z.string().min(1).max(80),
      lastName: z.string().min(1).max(80),
      countryCode: z.string().length(2),
      preferredCurrency: z.string().length(3),
      addressLine1: z.string().max(200).optional(),
      city: z.string().max(100).optional(),
      stateRegion: z.string().max(100).optional(),
      postalCode: z.string().max(30).optional(),
    }).parse(req.body);

    const { rows } = await pool.query(
      `UPDATE users SET first_name=$1, last_name=$2, country_code=$3, preferred_currency=$4,
       address_line1=$5, city=$6, state_region=$7, postal_code=$8, updated_at=NOW()
       WHERE id = $9 RETURNING id, email, first_name, last_name, country_code, preferred_currency`,
      [data.firstName, data.lastName, data.countryCode, data.preferredCurrency, data.addressLine1, data.city, data.stateRegion, data.postalCode, req.user.id]
    );
    res.json({ user: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.*, COALESCE(json_agg(oi.*) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    res.json({ orders: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/transactions', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT p.id, p.provider, p.provider_intent_id, p.method_brand, p.currency, p.amount_cents, p.refunded_cents, p.status, p.created_at,
              o.order_number, a.booking_ref
       FROM payments p
       LEFT JOIN orders o ON o.id = p.order_id
       LEFT JOIN appointments a ON a.id = p.appointment_id
       WHERE o.user_id = $1 OR a.user_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );
    res.json({ transactions: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:orderNumber/receipt', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.*, p.provider, p.provider_intent_id, p.status AS payment_status
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.order_number = $1 AND o.user_id = $2`,
      [req.params.orderNumber, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Receipt not found.' });
    res.setHeader('Content-Disposition', `attachment; filename="receipt-${rows[0].order_number}.json"`);
    return res.json(rows[0]);
  } catch (err) {
    return next(err);
  }
});

router.get('/appointments', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT a.*, s.name AS showroom_name, s.address AS showroom_address
       FROM appointments a
       JOIN showroom_locations s ON s.id = a.showroom_id
       WHERE a.user_id = $1 OR a.customer_email = $2
       ORDER BY a.created_at DESC`,
      [req.user.id, req.user.email]
    );
    res.json({ appointments: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/appointments/:bookingRef/cancel', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE appointments SET status = 'cancelled', updated_at = NOW()
       WHERE booking_ref = $1 AND (user_id = $2 OR customer_email = $3) AND status IN ('pending_payment', 'confirmed')
       RETURNING *`,
      [req.params.bookingRef, req.user.id, req.user.email]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Eligible appointment not found.' });
    res.json({ appointment: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/notifications', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20',
      [req.user.id]
    );
    res.json({ notifications: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/enquiries', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, topic, message, status, created_at FROM customer_enquiries WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ enquiries: rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
