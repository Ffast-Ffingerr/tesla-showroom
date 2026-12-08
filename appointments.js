const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { pool, withTransaction } = require('../config/db');
const { getActivePromotions, evaluateAppointmentPromotion } = require('../services/pricingEngine');
const { createStripePaymentIntent, createPayPalOrder } = require('../services/paymentService');
const { convertFromUsdCents } = require('../services/fxService');

const router = express.Router();

router.get('/showrooms', async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM showroom_locations WHERE is_active = true ORDER BY name');
    res.json({ showrooms: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/availability', async (req, res, next) => {
  try {
    const { showroomId, date } = z.object({
      showroomId: z.string().uuid(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }).parse(req.query);

    const candidateHours = [9, 10, 11, 13, 14, 15, 16, 17];
    const { rows: booked } = await pool.query(
      `SELECT lower(time_slot) AS start_ts, upper(time_slot) AS end_ts
       FROM appointments
       WHERE showroom_id = $1
         AND status IN ('pending_payment', 'confirmed')
         AND time_slot && tstzrange($2::timestamptz, ($2::date + 1)::timestamptz, '[)')`,
      [showroomId, `${date}T00:00:00Z`]
    );

    const slots = candidateHours.map((hour) => {
      const startIso = `${date}T${String(hour).padStart(2, '0')}:00:00Z`;
      const endIso = `${date}T${String(hour + 1).padStart(2, '0')}:00:00Z`;
      const sMs = Date.parse(startIso);
      const eMs = Date.parse(endIso);
      const conflict = booked.some((b) => Date.parse(b.start_ts) < eMs && Date.parse(b.end_ts) > sMs);
      return { startIso, endIso, label: `${String(hour).padStart(2, '0')}:00 UTC`, available: !conflict };
    });
    res.json({ slots });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.errors });
    return next(err);
  }
});

router.post('/book', async (req, res, next) => {
  try {
    const body = z.object({
      showroomId: z.string().uuid(),
      vehicleId: z.string().uuid().optional(),
      appointmentType: z.enum(['vehicle_consultation', 'showroom_visit', 'test_drive', 'configuration_consultation', 'purchase_consultation']),
      slotStartIso: z.string().datetime(),
      slotEndIso: z.string().datetime(),
      customerName: z.string().min(2).max(120),
      customerEmail: z.string().email(),
      customerPhone: z.string().min(5).max(30),
      currency: z.string().length(3).default('USD'),
      paymentProvider: z.enum(['stripe', 'paypal']),
      notes: z.string().max(1000).optional(),
    }).parse(req.body);

    const result = await withTransaction(async (client) => {
      const { rows: showrooms } = await client.query('SELECT * FROM showroom_locations WHERE id = $1 AND is_active = true', [body.showroomId]);
      if (!showrooms[0]) throw Object.assign(new Error('Showroom not found'), { status: 404 });

      let modelFamily = null;
      if (body.vehicleId) {
        const { rows: veh } = await client.query('SELECT model_family FROM vehicles WHERE id = $1', [body.vehicleId]);
        modelFamily = veh[0] ? veh[0].model_family : null;
      }

      const promotions = await getActivePromotions(client);
      const promo = evaluateAppointmentPromotion(modelFamily, promotions);
      const origUsd = Number(showrooms[0].appointment_fee_cents);
      const discountUsd = promo ? Math.round(origUsd * (Number(promo.discount_percent) / 100)) : 0;
      const finalUsd = origUsd - discountUsd;

      const fxOrig = await convertFromUsdCents(origUsd, body.currency);
      const fxDisc = await convertFromUsdCents(discountUsd, body.currency);
      const fxFinal = fxOrig.amountCents - fxDisc.amountCents;

      const bookingRef = `APT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const { rows: inserted } = await client.query(
        `INSERT INTO appointments (
           booking_ref, user_id, showroom_id, vehicle_id, appointment_type,
           time_slot, customer_name, customer_email, customer_phone,
           original_fee_cents, discount_cents, final_fee_cents, currency, promotion_id, status, notes
         )
         VALUES ($1, $2, $3, $4, $5, tstzrange($6::timestamptz, $7::timestamptz, '[)'), $8, $9, $10, $11, $12, $13, $14, $15, 'pending_payment', $16)
         RETURNING *`,
        [
          bookingRef, req.user ? req.user.id : null, body.showroomId, body.vehicleId || null,
          body.appointmentType, body.slotStartIso, body.slotEndIso,
          body.customerName, body.customerEmail.toLowerCase(), body.customerPhone,
          fxOrig.amountCents, fxDisc.amountCents, fxFinal, fxOrig.currency, promo ? promo.id : null, body.notes || null,
        ]
      );
      const appointment = inserted[0];

      let paymentPayload;
      if (body.paymentProvider === 'stripe') {
        const pi = await createStripePaymentIntent({
          amountCents: fxFinal,
          currency: fxOrig.currency,
          metadata: { kind: 'appointment', appointmentId: appointment.id, bookingRef },
          idempotencyKey: `apt-${appointment.id}`,
        });
        await client.query(
          `INSERT INTO payments (appointment_id, provider, provider_intent_id, currency, amount_cents, status)
           VALUES ($1, 'stripe', $2, $3, $4, 'requires_payment')`,
          [appointment.id, pi.id, fxOrig.currency, fxFinal]
        );
        paymentPayload = { provider: 'stripe', clientSecret: pi.client_secret, paymentIntentId: pi.id };
      } else {
        const pp = await createPayPalOrder({
          amountCents: fxFinal,
          currency: fxOrig.currency,
          referenceId: bookingRef,
          description: `Showroom Appointment ${bookingRef} (Not a vehicle purchase)`,
          idempotencyKey: `apt-pp-${appointment.id}`,
        });
        await client.query(
          `INSERT INTO payments (appointment_id, provider, provider_intent_id, currency, amount_cents, status)
           VALUES ($1, 'paypal', $2, $3, $4, 'requires_payment')`,
          [appointment.id, pp.id, fxOrig.currency, fxFinal]
        );
        paymentPayload = { provider: 'paypal', paypalOrderId: pp.id };
      }

      if (req.user) {
        await client.query(
          `INSERT INTO notifications (user_id, event_type, title, message, reference_id)
           VALUES ($1, 'appointment_request_received', 'Appointment Request Received', $2, $3)`,
          [req.user.id, `Booking ${bookingRef} reserved pending fee confirmation.`, bookingRef]
        );
      }

      return { appointment, payment: paymentPayload };
    });

    return res.status(201).json(result);
  } catch (err) {
    if (err.code === '23P01') {
      return res.status(409).json({ error: 'Selected showroom time slot was just booked. Please pick another time.' });
    }
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.errors });
    if (err.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

module.exports = router;
