const express = require('express');
const { z } = require('zod');
const { pool, withTransaction } = require('../config/db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { refundStripePayment, refundPayPalCapture } = require('../services/paymentService');

const router = express.Router();

router.use(requireAuth, requireAdmin());

router.get('/analytics', async (_req, res, next) => {
  try {
    const [ordersAgg, apptsAgg, stockAgg] = await Promise.all([
      pool.query(`SELECT order_kind, COUNT(*)::int AS count, COALESCE(SUM(total_cents),0)::bigint AS revenue_cents FROM orders WHERE status IN ('paid','processing','dispatched','delivered') GROUP BY order_kind`),
      pool.query(`SELECT status, COUNT(*)::int AS count FROM appointments GROUP BY status`),
      pool.query(`SELECT COUNT(*)::int AS low_stock_count FROM accessories WHERE stock_qty < 10`),
    ]);
    res.json({
      ordersByKind: ordersAgg.rows,
      appointmentsByStatus: apptsAgg.rows,
      lowStockAccessories: stockAgg.rows[0].low_stock_count,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export/orders.csv', async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT order_number, order_kind, status, currency, total_cents, customer_email, created_at FROM orders ORDER BY created_at DESC');
    const lines = ['order_number,order_kind,status,currency,total_cents,customer_email,created_at'];
    for (const r of rows) {
      lines.push(`${r.order_number},${r.order_kind},${r.status},${r.currency},${r.total_cents},"${r.customer_email}",${r.created_at.toISOString()}`);
    }
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="orders-report.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
});

router.post('/vehicles', requireAdmin(['super_admin', 'inventory_manager']), async (req, res, next) => {
  try {
    const v = z.object({
      slug: z.string().min(2),
      modelFamily: z.enum(['Model 3', 'Model Y', 'Model S', 'Model X', 'Cybertruck', 'Other']),
      trimName: z.string().min(2),
      modelYear: z.number().int().min(2012).max(2028),
      condition: z.enum(['new', 'used', 'pre_owned']),
      basePriceCents: z.number().int().nonnegative(),
      epaRangeMiles: z.number().int().positive(),
      accelerationSec: z.number().positive().optional(),
      topSpeedMph: z.number().int().positive().optional(),
      drivetrain: z.string().min(2),
      batteryInfo: z.string().min(2),
      warrantySummary: z.string().min(2),
      description: z.string().min(2),
      deliveryEstimateText: z.string().min(2),
    }).parse(req.body);

    const { rows } = await pool.query(
      `INSERT INTO vehicles (slug, model_family, trim_name, model_year, condition, base_price_cents, epa_range_miles, acceleration_0_60_sec, top_speed_mph, drivetrain, battery_info, warranty_summary, description, delivery_estimate_text)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [v.slug, v.modelFamily, v.trimName, v.modelYear, v.condition, v.basePriceCents, v.epaRangeMiles, v.accelerationSec || null, v.topSpeedMph || null, v.drivetrain, v.batteryInfo, v.warrantySummary, v.description, v.deliveryEstimateText]
    );
    res.status(201).json({ vehicle: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/vehicles/:id', requireAdmin(['super_admin', 'inventory_manager']), async (req, res, next) => {
  try {
    const { basePriceCents, isPublished, trimName } = req.body;
    const { rows } = await pool.query(
      'UPDATE vehicles SET base_price_cents = COALESCE($1, base_price_cents), is_published = COALESCE($2, is_published), trim_name = COALESCE($3, trim_name), updated_at = NOW() WHERE id = $4 RETURNING *',
      [basePriceCents, isPublished, trimName, req.params.id]
    );
    res.json({ vehicle: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/vehicles/:id', requireAdmin(['super_admin', 'inventory_manager']), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM vehicles WHERE id = $1', [req.params.id]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.post('/vehicles/:id/configurations', requireAdmin(['super_admin', 'inventory_manager']), async (req, res, next) => {
  try {
    const c = z.object({
      optionType: z.enum(['paint', 'interior', 'wheels', 'software', 'tow_hitch', 'seating']),
      optionCode: z.string().min(1),
      label: z.string().min(1),
      priceDeltaCents: z.number().int(),
      rangeDeltaMiles: z.number().int().default(0),
      swatchHex: z.string().optional(),
    }).parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (vehicle_id, option_type, option_code) DO UPDATE SET label=$4, price_delta_cents=$5, range_delta_miles=$6, swatch_hex=$7
       RETURNING *`,
      [req.params.id, c.optionType, c.optionCode, c.label, c.priceDeltaCents, c.rangeDeltaMiles, c.swatchHex || null]
    );
    res.status(201).json({ configuration: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/inventory', requireAdmin(['super_admin', 'inventory_manager']), async (req, res, next) => {
  try {
    const inv = z.object({
      vehicleId: z.string().uuid(),
      vin: z.string().min(11).max(17),
      condition: z.enum(['new', 'used', 'pre_owned']),
      odometerMiles: z.number().int().nonnegative().default(0),
      paintCode: z.string(),
      interiorCode: z.string(),
      wheelCode: z.string(),
      actualPriceCents: z.number().int().nonnegative(),
      showroomCode: z.string().default('TX-AUS'),
    }).parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO inventory (vehicle_id, vin, condition, odometer_miles, paint_code, interior_code, wheel_code, actual_price_cents, showroom_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [inv.vehicleId, inv.vin.toUpperCase(), inv.condition, inv.odometerMiles, inv.paintCode, inv.interiorCode, inv.wheelCode, inv.actualPriceCents, inv.showroomCode]
    );
    res.status(201).json({ inventoryItem: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/inventory/:id', requireAdmin(['super_admin', 'inventory_manager']), async (req, res, next) => {
  try {
    const { status, actualPriceCents } = req.body;
    const { rows } = await pool.query(
      'UPDATE inventory SET status = COALESCE($1, status), actual_price_cents = COALESCE($2, actual_price_cents), updated_at = NOW() WHERE id = $3 RETURNING *',
      [status, actualPriceCents, req.params.id]
    );
    res.json({ inventoryItem: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/accessories', requireAdmin(['super_admin', 'inventory_manager']), async (req, res, next) => {
  try {
    const a = z.object({
      categoryId: z.string().uuid(),
      sku: z.string().min(2),
      slug: z.string().min(2),
      name: z.string().min(2),
      description: z.string().min(2),
      priceCents: z.number().int().nonnegative(),
      stockQty: z.number().int().nonnegative(),
      isGenuineOem: z.boolean().default(true),
      manufacturerName: z.string().default('Tesla OEM'),
    }).parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO accessories (category_id, sku, slug, name, description, price_cents, stock_qty, is_genuine_oem, manufacturer_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [a.categoryId, a.sku, a.slug, a.name, a.description, a.priceCents, a.stockQty, a.isGenuineOem, a.manufacturerName]
    );
    res.status(201).json({ accessory: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/accessories/:id', requireAdmin(['super_admin', 'inventory_manager']), async (req, res, next) => {
  try {
    const { priceCents, stockQty, priceVerified } = req.body;
    const { rows } = await pool.query(
      'UPDATE accessories SET price_cents = COALESCE($1, price_cents), stock_qty = COALESCE($2, stock_qty), price_verified = COALESCE($3, price_verified), updated_at = NOW() WHERE id = $4 RETURNING *',
      [priceCents, stockQty, priceVerified, req.params.id]
    );
    res.json({ accessory: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/promotions', async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM promotions ORDER BY created_at DESC');
    res.json({ promotions: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/promotions/:id', requireAdmin(['super_admin', 'sales_ops']), async (req, res, next) => {
  try {
    const { discountPercent, isActive, eligibleModels, excludedIds, conditionsText, startsAt, endsAt } = req.body;
    const { rows } = await pool.query(
      `UPDATE promotions SET
         discount_percent = COALESCE($1, discount_percent),
         is_active = COALESCE($2, is_active),
         eligible_models = COALESCE($3, eligible_models),
         excluded_ids = COALESCE($4, excluded_ids),
         conditions_text = COALESCE($5, conditions_text),
         starts_at = COALESCE($6, starts_at),
         ends_at = COALESCE($7, ends_at),
         updated_at = NOW()
       WHERE id = $8 RETURNING *`,
      [discountPercent, isActive, eligibleModels ? JSON.stringify(eligibleModels) : null, excludedIds ? JSON.stringify(excludedIds) : null, conditionsText, startsAt, endsAt, req.params.id]
    );
    res.json({ promotion: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/appointments', async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM appointments ORDER BY created_at DESC LIMIT 100');
    res.json({ appointments: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/appointments/:id', requireAdmin(['super_admin', 'sales_ops']), async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    const { rows } = await pool.query(
      'UPDATE appointments SET status = COALESCE($1, status), notes = COALESCE($2, notes), updated_at = NOW() WHERE id = $3 RETURNING *',
      [status, notes, req.params.id]
    );
    res.json({ appointment: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const kind = req.query.kind;
    const { rows } = kind
      ? await pool.query('SELECT * FROM orders WHERE order_kind = $1 ORDER BY created_at DESC LIMIT 100', [kind])
      : await pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 100');
    res.json({ orders: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/payments', async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM payments ORDER BY created_at DESC LIMIT 100');
    res.json({ payments: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/deliveries/:id', requireAdmin(['super_admin', 'sales_ops']), async (req, res, next) => {
  try {
    const { status, trackingNumber, estimatedWindow } = req.body;
    const { rows } = await pool.query(
      `UPDATE deliveries SET status = COALESCE($1, status), tracking_number = COALESCE($2, tracking_number), estimated_window = COALESCE($3, estimated_window), updated_at = NOW()
       WHERE id = $4 RETURNING *`,
      [status, trackingNumber, estimatedWindow, req.params.id]
    );
    if (rows[0]) {
      const { rows: ord } = await pool.query('SELECT user_id, order_number FROM orders WHERE id = $1', [rows[0].order_id]);
      if (ord[0]?.user_id) {
        await pool.query(
          `INSERT INTO notifications (user_id, event_type, title, message, reference_id)
           VALUES ($1, 'delivery_status_updated', 'Delivery Status Updated', $2, $3)`,
          [ord[0].user_id, `Order ${ord[0].order_number} delivery status: ${rows[0].status}.`, ord[0].order_number]
        );
      }
    }
    res.json({ delivery: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/payments/:id/refund', requireAdmin(['super_admin', 'sales_ops']), async (req, res, next) => {
  try {
    const { amountCents, note } = z.object({ amountCents: z.number().int().positive(), note: z.string().optional() }).parse(req.body);
    const updated = await withTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [req.params.id]);
      const p = rows[0];
      if (!p || p.status !== 'succeeded') throw Object.assign(new Error('Eligible succeeded payment not found.'), { status: 404 });

      if (p.provider === 'stripe') {
        await refundStripePayment({ paymentIntentId: p.provider_intent_id, amountCents });
      } else {
        await refundPayPalCapture({ captureId: p.provider_charge_id, amountCents, currency: p.currency, note });
      }

      const newRefunded = Number(p.refunded_cents) + amountCents;
      const newStatus = newRefunded >= Number(p.amount_cents) ? 'refunded' : 'partially_refunded';
      const resPay = await client.query(
        'UPDATE payments SET refunded_cents = $1, status = $2, updated_at = NOW() WHERE id = $3 RETURNING *',
        [newRefunded, newStatus, p.id]
      );
      return resPay.rows[0];
    });
    res.json({ payment: updated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

router.get('/users', requireAdmin(['super_admin']), async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT id, email, first_name, last_name, country_code, is_active, created_at FROM users ORDER BY created_at DESC LIMIT 100');
    res.json({ users: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id', requireAdmin(['super_admin']), async (req, res, next) => {
  try {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const { rows } = await pool.query('UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2 RETURNING id, email, is_active', [isActive, req.params.id]);
    res.json({ user: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/enquiries', requireAdmin(['super_admin', 'support_agent']), async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM customer_enquiries ORDER BY created_at DESC LIMIT 100');
    res.json({ enquiries: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/enquiries/:id', requireAdmin(['super_admin', 'support_agent']), async (req, res, next) => {
  try {
    const { status, adminNotes } = req.body;
    const { rows } = await pool.query(
      'UPDATE customer_enquiries SET status = COALESCE($1, status), admin_notes = COALESCE($2, admin_notes), updated_at = NOW() WHERE id = $3 RETURNING *',
      [status, adminNotes, req.params.id]
    );
    res.json({ enquiry: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/content/:key', requireAdmin(['super_admin', 'sales_ops']), async (req, res, next) => {
  try {
    const { title, body } = z.object({ title: z.string(), body: z.record(z.any()) }).parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO site_content (key, title, body) VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET title = $2, body = $3, updated_at = NOW() RETURNING *`,
      [req.params.key, title, JSON.stringify(body)]
    );
    res.json({ content: rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
