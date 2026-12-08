INSERT INTO showroom_locations (code, name, address, city, state_region, country_code, latitude, longitude, timezone, appointment_fee_cents)
VALUES
  ('TX-AUS', 'Austin Flagship Showroom', '13101 Harold Green Rd', 'Austin', 'TX', 'US', 30.224400, -97.617200, 'America/Chicago', 15000),
  ('CA-PA', 'Palo Alto Experience Center', '4180 El Camino Real', 'Palo Alto', 'CA', 'US', 37.411900, -122.126400, 'America/Los_Angeles', 15000),
  ('UK-LON', 'London West Showroom', '394 Chiswick High Rd', 'London', 'Greater London', 'GB', 51.492600, -0.265100, 'Europe/London', 15000)
ON CONFLICT (code) DO NOTHING;

INSERT INTO promotions (code, name, campaign_type, discount_percent, applies_to, eligible_models, conditions_text, starts_at, ends_at, is_active)
VALUES
  (
    'XMAS25VEHICLE',
    'Christmas Showroom Event — 25% Off Eligible Vehicles',
    'christmas_vehicle',
    25.00,
    'vehicle',
    '["Model 3", "Model Y", "Model S", "Model X", "Cybertruck"]'::jsonb,
    'Applies to eligible showroom inventory verified at checkout. Subject to dealer promotional terms.',
    '2026-12-01T00:00:00Z',
    '2027-01-05T23:59:59Z',
    true
  ),
  (
    'XMAS50APPT',
    'Christmas Showroom Event — 50% Off Appointment Fees',
    'christmas_appointment',
    50.00,
    'appointment',
    '["Model 3", "Model Y", "Model S", "Model X", "Cybertruck"]'::jsonb,
    'Reduces eligible showroom consultation and test-drive booking fees by 50%. An appointment is not a completed vehicle purchase.',
    '2026-12-01T00:00:00Z',
    '2027-01-05T23:59:59Z',
    true
  ),
  (
    'HOLIDAY10ACC',
    'Holiday Accessories — 10% Off Eligible Gear',
    'accessory_code',
    10.00,
    'accessory',
    '[]'::jsonb,
    'Valid on independent or bundled accessory orders.',
    '2026-12-01T00:00:00Z',
    '2027-01-05T23:59:59Z',
    true
  )
ON CONFLICT (code) DO NOTHING;

INSERT INTO vehicles (
  slug, model_family, trim_name, model_year, condition, production_status,
  base_price_cents, epa_range_miles, acceleration_0_60_sec, top_speed_mph, drivetrain,
  peak_hp, battery_info, seating_capacity, cargo_cu_ft, towing_lbs, supercharging_max_kw,
  warranty_summary, description, exterior_images, interior_images, delivery_estimate_text
) VALUES
  (
    'model-3-rwd-2026', 'Model 3', 'Standard Rear-Wheel Drive', 2026, 'new', 'active',
    3863000, 321, 5.80, NULL, 'Rear-Wheel Drive',
    NULL, 'Up to 170 miles added in 15 minutes (225 kW max Supercharging)', 5, 24.0, 0, 225,
    'Basic Vehicle: 4 yr / 50,000 mi; Battery & Drive Unit: 8 yr / 100,000 mi',
    'Sports sedan with 16-inch center touchscreen, acoustic glass, and 18" or 19" wheel options.',
    '["/assets/images/model3-ext-1.jpg", "/assets/images/model3-ext-2.jpg"]'::jsonb,
    '["/assets/images/model3-int-1.jpg"]'::jsonb,
    'Confirm allocation window at checkout'
  ),
  (
    'model-3-performance-2026', 'Model 3', 'Performance All-Wheel Drive', 2026, 'new', 'active',
    5663000, 315, 3.10, NULL, 'Dual Motor All-Wheel Drive',
    460, 'Performance powertrain (250 kW max Supercharging ref)', 5, 24.0, 0, 250,
    'Basic Vehicle: 4 yr / 50,000 mi; Battery & Drive Unit: 8 yr / 120,000 mi (WLTP ref)',
    'Latest-generation Performance drive unit with 460 hp peak output (international Performance spec).',
    '["/assets/images/model3-perf-1.jpg"]'::jsonb,
    '["/assets/images/model3-perf-int.jpg"]'::jsonb,
    'Confirm allocation window at checkout'
  ),
  (
    'model-y-rwd-2026', 'Model Y', 'Standard Rear-Wheel Drive', 2026, 'new', 'active',
    3999000, 348, 6.80, 125, 'Rear-Wheel Drive',
    NULL, 'Up to 166 miles added in 15 minutes', 5, 76.0, 3500, NULL,
    'Vehicle Limited Warranty',
    'Midsize all-electric SUV with 76 cu ft cargo capacity and optional Class II steel tow bar.',
    '["/assets/images/modely-ext-1.jpg"]'::jsonb,
    '["/assets/images/modely-int-1.jpg"]'::jsonb,
    'Confirm allocation window at checkout'
  ),
  (
    'model-y-awd-2026', 'Model Y', 'Premium Dual Motor All-Wheel Drive', 2026, 'new', 'active',
    5163000, 327, 4.30, NULL, 'Dual Motor All-Wheel Drive',
    NULL, 'Long Range Dual Motor AWD architecture', 5, 76.0, 3500, 250,
    'Vehicle Limited Warranty',
    'Dual-motor all-weather capability (4,473 lbs curb mass) with panoramic glass and 16-inch touchscreen.',
    '["/assets/images/modely-awd-1.jpg"]'::jsonb,
    '["/assets/images/modely-int-1.jpg"]'::jsonb,
    'Confirm allocation window at checkout'
  ),
  (
    'model-s-plaid-2026', 'Model S', 'Plaid Tri-Motor (Final Inventory)', 2026, 'new', 'final_inventory',
    11163000, 368, 1.99, 200, 'Tri Motor All-Wheel Drive',
    1020, '250 kW Max Supercharging (up to 205 mi in 15 min on Long Range ref)', 5, NULL, 0, 250,
    'Basic Vehicle: 4 yr / 50,000 mi; Battery & Drive Unit: 8 yr / 150,000 mi',
    'Flagship tri-motor sedan with 1,020 hp, torque vectoring, and 17.4-inch + 9.4-inch displays. Limited to existing inventory.',
    '["/assets/images/models-plaid-1.jpg"]'::jsonb,
    '["/assets/images/models-int-1.jpg"]'::jsonb,
    'Subject to remaining showroom/dealer inventory verification'
  ),
  (
    'model-x-awd-2026', 'Model X', 'Dual Motor All-Wheel Drive (Final Inventory)', 2026, 'new', 'final_inventory',
    10163000, 352, 3.80, 155, 'Dual Motor All-Wheel Drive',
    670, '250 kW Max Supercharging (up to 179 mi added in 15 min)', 5, 94.5, 5000, 250,
    'Basic Vehicle: 4 yr / 50,000 mi; Battery & Drive Unit: 8 yr / 150,000 mi',
    'Falcon Wing SUV with HEPA filtration and 5,000 lbs towing. Limited to existing inventory and pre-owned stock.',
    '["/assets/images/modelx-ext-1.jpg"]'::jsonb,
    '["/assets/images/modelx-int-1.jpg"]'::jsonb,
    'Subject to remaining showroom/dealer inventory verification'
  ),
  (
    'cybertruck-awd-2026', 'Cybertruck', 'Dual Motor All-Wheel Drive', 2026, 'new', 'active',
    7223500, 340, 4.10, 112, 'Dual Motor All-Wheel Drive',
    600, '123 kWh 816V Lithium-Ion Pack (350 kW DC @ 800V)', 5, 117.3, 7500, 350,
    'Vehicle Limited Warranty',
    'Full-size electric crew-cab pickup with 9.6 kW Vehicle-to-Load cabin/bed outlets and 48V electrical system.',
    '["/assets/images/cybertruck-ext-1.jpg"]'::jsonb,
    '["/assets/images/cybertruck-int-1.jpg"]'::jsonb,
    'Confirm allocation window at checkout'
  ),
  (
    'cybertruck-cyberbeast-2026', 'Cybertruck', 'Cyberbeast Tri-Motor', 2026, 'new', 'active',
    10223500, 320, 2.60, 130, 'Tri Motor All-Wheel Drive',
    845, '123 kWh 816V Lithium-Ion Pack (350 kW DC @ 800V)', 5, 120.0, 11000, 350,
    'Vehicle Limited Warranty',
    'Tri-motor flagship pickup delivering 845 hp, adaptive air suspension, and 11,000 lbs towing.',
    '["/assets/images/cyberbeast-ext-1.jpg"]'::jsonb,
    '["/assets/images/cybertruck-int-1.jpg"]'::jsonb,
    'Confirm allocation window at checkout'
  ),
  (
    'model-3-cpo-2023', 'Model 3', 'Long Range AWD (Certified Pre-Owned)', 2023, 'pre_owned', 'active',
    3630000, 309, 3.70, 145, 'Dual Motor All-Wheel Drive',
    NULL, '2023 Certified Pre-Owned Refurbished Pack (22,522 mi)', 5, NULL, 0, 250,
    'Pre-Owned Inspection & Balance Terms Apply',
    '2023 Certified Pre-Owned Model 3 Long Range AWD with Acceleration Boost and Cold Weather Feature.',
    '["/assets/images/model3-cpo-1.jpg"]'::jsonb,
    '["/assets/images/model3-cpo-int.jpg"]'::jsonb,
    'Subject to physical VIN verification'
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO product_categories (slug, name, parent_group, sort_order) VALUES
  ('charging-equipment', 'Charging Accessories', 'charging', 1),
  ('interior-protection', 'Interior Accessories', 'interior', 2),
  ('exterior-protection', 'Exterior Accessories', 'exterior', 3),
  ('technology-electronics', 'Technology & Mounts', 'technology', 4),
  ('apparel-merchandise', 'Merchandise & Apparel', 'merchandise', 5)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO accessories (category_id, sku, slug, name, description, compatible_models, price_cents, price_verified, stock_qty, is_genuine_oem, manufacturer_name, variations, images)
SELECT id, 'TSL-WC-GEN3', 'wall-connector', 'Tesla Wall Connector', 'Hardwired home charging solution adding up to 44 miles of range per hour.', '["Model 3","Model Y","Model S","Model X","Cybertruck"]'::jsonb, 63500, true, 48, true, 'Tesla OEM', '[{"label":"24 ft Cable / White Glass","delta_cents":0}]'::jsonb, '["/assets/images/acc-wall-connector.jpg"]'::jsonb
FROM product_categories WHERE slug = 'charging-equipment'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO accessories (category_id, sku, slug, name, description, compatible_models, price_cents, price_verified, stock_qty, is_genuine_oem, manufacturer_name, variations, images)
SELECT id, 'TSL-MC-MOBILE', 'mobile-connector', 'Mobile Connector', 'Portable charging equipment adding up to 30 miles per hour on compatible outlets.', '["Model 3","Model Y","Model S","Model X","Cybertruck"]'::jsonb, 30000, true, 65, true, 'Tesla OEM', '[{"label":"Standard Bundle","delta_cents":0}]'::jsonb, '["/assets/images/acc-mobile-connector.jpg"]'::jsonb
FROM product_categories WHERE slug = 'charging-equipment'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO accessories (category_id, sku, slug, name, description, compatible_models, price_cents, price_verified, stock_qty, is_genuine_oem, manufacturer_name, variations, images)
SELECT id, 'TSL-CCS1-NACS', 'ccs1-nacs-adapter', 'CCS1 to NACS Charging Adapter', 'Enables charging at third-party CCS1 DC fast charging stations.', '["Model 3","Model Y","Model S","Model X"]'::jsonb, 20000, true, 32, true, 'Tesla OEM', '[{"label":"Standard","delta_cents":0}]'::jsonb, '["/assets/images/acc-ccs1.jpg"]'::jsonb
FROM product_categories WHERE slug = 'charging-equipment'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO accessories (category_id, sku, slug, name, description, compatible_models, price_cents, price_verified, stock_qty, is_genuine_oem, manufacturer_name, variations, images)
SELECT id, 'TSL-MY-LINERS', 'model-y-all-weather-liners', 'Model Y All-Weather Interior Liners', 'Interior floor protection liners for front and rear footwells.', '["Model Y"]'::jsonb, 24000, true, 40, true, 'Tesla OEM', '[{"label":"5-Seat Set","delta_cents":0}]'::jsonb, '["/assets/images/acc-my-liners.jpg"]'::jsonb
FROM product_categories WHERE slug = 'interior-protection'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO accessories (category_id, sku, slug, name, description, compatible_models, price_cents, price_verified, stock_qty, is_genuine_oem, manufacturer_name, variations, images)
SELECT id, 'TSL-ROOF-RACK', 'model-y-roof-rack', 'Model Y Roof Rack', 'Exterior roof rack assembly with integrated mounts.', '["Model Y"]'::jsonb, 50000, true, 19, true, 'Tesla OEM', '[{"label":"Anodized Black","delta_cents":0}]'::jsonb, '["/assets/images/acc-roof-rack.jpg"]'::jsonb
FROM product_categories WHERE slug = 'exterior-protection'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO accessories (category_id, sku, slug, name, description, compatible_models, price_cents, price_verified, stock_qty, is_genuine_oem, manufacturer_name, variations, images)
SELECT id, '3P-SPIGEN-GLASS', 'spigen-screen-protector', 'Spigen Compatible Screen Protector', 'Third-party compatible tempered glass screen protector. Confirm retail price in Admin Dashboard.', '["Model 3","Model Y"]'::jsonb, 5000, false, 120, false, 'Spigen (Third-Party Compatible)', '[{"label":"Center Touchscreen","delta_cents":0}]'::jsonb, '["/assets/images/acc-spigen-glass.jpg"]'::jsonb
FROM product_categories WHERE slug = 'technology-electronics'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO accessories (category_id, sku, slug, name, description, compatible_models, price_cents, price_verified, stock_qty, is_genuine_oem, manufacturer_name, variations, images)
SELECT id, 'TSL-MERCH-CAP', 'showroom-insulated-tumbler', 'Minimalist EV Insulated Tumbler & Cap', 'Branded drinkware and apparel item. Verify store SKU price in Admin Dashboard before publishing.', '["All"]'::jsonb, 4500, false, 75, true, 'Showroom Merchandise', '[{"label":"Matte Black","delta_cents":0},{"label":"Silver","delta_cents":0}]'::jsonb, '["/assets/images/acc-merch.jpg"]'::jsonb
FROM product_categories WHERE slug = 'apparel-merchandise'
ON CONFLICT (sku) DO NOTHING;
