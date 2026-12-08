const express = require('express');
const { z } = require('zod');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { getActivePromotions, evaluateVehiclePromotion } = require('../services/pricingEngine');

const router = express.Router();

router.get('/vehicles', async (req, res, next) => {
  try {
    const { model, condition } = req.query;
    const params = [];
    const clauses = ['v.is_published = true'];
    if (model) {
      params.push(model);
      clauses.push(`v.model_family = $${params.length}`);
    }
    if (condition) {
      params.push(condition);
      clauses.push(`v.condition = $${params.length}`);
    }
    const promotions = await getActivePromotions();
    const { rows } = await pool.query(
      `SELECT v.*,
              (SELECT COUNT(*)::int FROM inventory i WHERE i.vehicle_id = v.id AND i.status = 'available') AS available_units
       FROM vehicles v
       WHERE ${clauses.join(' AND ')}
       ORDER BY v.base_price_cents ASC`,
      params
    );
    const enriched = rows.map((v) => {
      const promo = evaluateVehiclePromotion(v, promotions);
      const discountCents = promo ? Math.round(Number(v.base_price_cents) * (Number(promo.discount_percent) / 100)) : 0;
      return {
        ...v,
        promotion: promo ? { name: promo.name, discountPercent: Number(promo.discount_percent), discountCents, finalPriceCents: Number(v.base_price_cents) - discountCents } : null,
      };
    });
    res.json({ vehicles: enriched });
  } catch (err) {
    next(err);
  }
});

router.get('/vehicles/:slug', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM vehicles WHERE slug = $1 AND is_published = true', [req.params.slug]);
    if (!rows[0]) return res.status(404).json({ error: 'Vehicle not found.' });
    const vehicle = rows[0];
    const [configs, inventory, promotions] = await Promise.all([
      pool.query('SELECT * FROM vehicle_configurations WHERE vehicle_id = $1 AND is_available = true ORDER BY option_type, price_delta_cents', [vehicle.id]),
      pool.query("SELECT * FROM inventory WHERE vehicle_id = $1 AND status = 'available' ORDER BY actual_price_cents ASC", [vehicle.id]),
      getActivePromotions(),
    ]);
    const promo = evaluateVehiclePromotion(vehicle, promotions);
    const discountCents = promo ? Math.round(Number(vehicle.base_price_cents) * (Number(promo.discount_percent) / 100)) : 0;
    return res.json({
      vehicle,
      configurations: configs.rows,
      inventory: inventory.rows,
      promotion: promo ? { name: promo.name, discountPercent: Number(promo.discount_percent), discountCents, finalPriceCents: Number(vehicle.base_price_cents) - discountCents, conditions: promo.conditions_text } : null,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/compare', async (req, res, next) => {
  try {
    const slugs = String(req.query.slugs || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4);
    if (slugs.length === 0) return res.json({ vehicles: [] });
    const { rows } = await pool.query('SELECT * FROM vehicles WHERE slug = ANY($1::text[]) AND is_published = true', [slugs]);
    return res.json({ vehicles: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/inventory', async (req, res, next) => {
  try {
    const { condition, model, maxPriceCents } = req.query;
    const params = [];
    const clauses = ["i.status = 'available'", 'v.is_published = true'];
    if (condition) {
      if (condition === 'used_all') {
        clauses.push("i.condition IN ('used', 'pre_owned')");
      } else {
        params.push(condition);
        clauses.push(`i.condition = $${params.length}`);
      }
    }
    if (model) {
      params.push(model);
      clauses.push(`v.model_family = $${params.length}`);
    }
    if (maxPriceCents) {
      params.push(Number(maxPriceCents));
      clauses.push(`i.actual_price_cents <= $${params.length}`);
    }
    const { rows } = await pool.query(
      `SELECT i.*, v.slug, v.model_family, v.trim_name, v.model_year, v.epa_range_miles, v.acceleration_0_60_sec, v.top_speed_mph, v.exterior_images
       FROM inventory i
       JOIN vehicles v ON v.id = i.vehicle_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY i.actual_price_cents ASC`,
      params
    );
    res.json({ inventory: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/accessories', async (req, res, next) => {
  try {
    const { group, model, q } = req.query;
    const params = [];
    const clauses = ['a.is_published = true'];
    if (group) {
      params.push(group);
      clauses.push(`pc.parent_group = $${params.length}`);
    }
    if (model) {
      params.push(JSON.stringify([model]));
      clauses.push(`(a.compatible_models @> $${params.length}::jsonb OR a.compatible_models @> '["All"]'::jsonb)`);
    }
    if (q) {
      params.push(`%${q}%`);
      clauses.push(`(a.name ILIKE $${params.length} OR a.description ILIKE $${params.length})`);
    }
    const { rows } = await pool.query(
      `SELECT a.*, pc.name AS category_name, pc.parent_group
       FROM accessories a
       JOIN product_categories pc ON pc.id = a.category_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY pc.sort_order, a.name`,
      params
    );
    res.json({ accessories: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/accessories/:slug', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT a.*, pc.name AS category_name, pc.parent_group
       FROM accessories a
       JOIN product_categories pc ON pc.id = a.category_id
       WHERE a.slug = $1 AND a.is_published = true`,
      [req.params.slug]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Accessory not found.' });
    const accessory = rows[0];
    const [reviews, related] = await Promise.all([
      pool.query(
        `SELECT r.rating, r.title, r.body, r.verified_purchase, r.created_at, u.first_name
         FROM accessory_reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.accessory_id = $1
         ORDER BY r.created_at DESC`,
        [accessory.id]
      ),
      pool.query(
        `SELECT id, slug, name, price_cents, images, is_genuine_oem
         FROM accessories
         WHERE category_id = $1 AND id <> $2 AND is_published = true
         LIMIT 4`,
        [accessory.category_id, accessory.id]
      ),
    ]);
    return res.json({ accessory, reviews: reviews.rows, related: related.rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/accessories/:slug/reviews', requireAuth, async (req, res, next) => {
  try {
    const data = z.object({
      rating: z.number().int().min(1).max(5),
      title: z.string().min(2).max(120),
      body: z.string().min(5).max(2000),
    }).parse(req.body);

    const { rows: accRows } = await pool.query('SELECT id FROM accessories WHERE slug = $1', [req.params.slug]);
    if (!accRows[0]) return res.status(404).json({ error: 'Accessory not found.' });

    const { rows: orderRows } = await pool.query(
      `SELECT o.id FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1 AND oi.accessory_id = $2 AND o.status IN ('paid', 'processing', 'dispatched', 'delivered')
       LIMIT 1`,
      [req.user.id, accRows[0].id]
    );
    if (!orderRows[0]) {
      return res.status(403).json({ error: 'Only verified purchasers of this item can post a review.' });
    }

    const { rows } = await pool.query(
      `INSERT INTO accessory_reviews (accessory_id, user_id, order_id, rating, title, body, verified_purchase)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       RETURNING *`,
      [accRows[0].id, req.user.id, orderRows[0].id, data.rating, data.title, data.body]
    );
    return res.status(201).json({ review: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'You already reviewed this product.' });
    return next(err);
  }
});

router.get('/promotions/active', async (_req, res, next) => {
  try {
    const promotions = await getActivePromotions();
    res.json({ promotions });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
