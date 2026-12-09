INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
SELECT id, 'paint', 'SOLID_BLACK', 'Diamond Black (Included)', 0, 0, '#141414' FROM vehicles
ON CONFLICT (vehicle_id, option_type, option_code) DO NOTHING;

INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
SELECT id, 'paint', 'PEARL_WHITE', 'Pearl White Multi-Coat', 100000, 0, '#f4f4f6' FROM vehicles
ON CONFLICT (vehicle_id, option_type, option_code) DO NOTHING;

INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
SELECT id, 'paint', 'ULTRA_RED', 'Ultra Red', 200000, 0, '#b8141a' FROM vehicles
ON CONFLICT (vehicle_id, option_type, option_code) DO NOTHING;

INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
SELECT id, 'interior', 'ALL_BLACK', 'All Black Premium Interior', 0, 0, '#18181b' FROM vehicles
ON CONFLICT (vehicle_id, option_type, option_code) DO NOTHING;

INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
SELECT id, 'interior', 'BLACK_WHITE', 'Black and White Interior', 100000, 0, '#e5e7eb' FROM vehicles
ON CONFLICT (vehicle_id, option_type, option_code) DO NOTHING;

INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
SELECT id, 'wheels', 'STD_AERO', 'Standard Aero / 18" Wheels', 0, 0, '#52525b' FROM vehicles
ON CONFLICT (vehicle_id, option_type, option_code) DO NOTHING;

INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
SELECT id, 'wheels', 'SPORT_UPGRADE', 'Sport / Nova 19"–20" Wheels', 150000, -18, '#a1a1aa' FROM vehicles
ON CONFLICT (vehicle_id, option_type, option_code) DO NOTHING;

INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
SELECT id, 'software', 'AUTOPILOT_STD', 'Standard Driver Assistance (Included)', 0, 0, NULL FROM vehicles
ON CONFLICT (vehicle_id, option_type, option_code) DO NOTHING;

INSERT INTO vehicle_configurations (vehicle_id, option_type, option_code, label, price_delta_cents, range_delta_miles, swatch_hex)
SELECT id, 'software', 'FSD_SUPERVISED', 'Full Self-Driving (Supervised)', 800000, 0, NULL FROM vehicles
ON CONFLICT (vehicle_id, option_type, option_code) DO NOTHING;

INSERT INTO inventory (vehicle_id, vin, condition, odometer_miles, battery_soh_pct, paint_code, interior_code, wheel_code, actual_price_cents, showroom_code, status, notes)
SELECT id, '5YJ3E1EA1TF000101', 'new', 8, 100.00, 'PEARL_WHITE', 'ALL_BLACK', 'STD_AERO', 3963000, 'TX-AUS', 'available', 'New showroom allocation ready for delivery or collection'
FROM vehicles WHERE slug = 'model-3-rwd-2026'
ON CONFLICT (vin) DO NOTHING;

INSERT INTO inventory (vehicle_id, vin, condition, odometer_miles, battery_soh_pct, paint_code, interior_code, wheel_code, actual_price_cents, showroom_code, status, notes)
SELECT id, '7SAYGDEE5TF000202', 'new', 12, 100.00, 'ULTRA_RED', 'BLACK_WHITE', 'SPORT_UPGRADE', 5613000, 'CA-PA', 'available', 'Dual Motor AWD showroom unit'
FROM vehicles WHERE slug = 'model-y-awd-2026'
ON CONFLICT (vin) DO NOTHING;

INSERT INTO inventory (vehicle_id, vin, condition, odometer_miles, battery_soh_pct, paint_code, interior_code, wheel_code, actual_price_cents, showroom_code, status, notes)
SELECT id, '7G2CEHED8TA000303', 'new', 15, 100.00, 'SOLID_BLACK', 'ALL_BLACK', 'STD_AERO', 7223500, 'TX-AUS', 'available', 'Cybertruck Dual Motor AWD unit'
FROM vehicles WHERE slug = 'cybertruck-awd-2026'
ON CONFLICT (vin) DO NOTHING;

INSERT INTO inventory (vehicle_id, vin, condition, odometer_miles, battery_soh_pct, paint_code, interior_code, wheel_code, actual_price_cents, showroom_code, status, notes)
SELECT id, '5YJSA1E6XTF000404', 'new', 21, 100.00, 'SOLID_BLACK', 'ALL_BLACK', 'SPORT_UPGRADE', 11163000, 'CA-PA', 'available', 'Final remaining inventory unit'
FROM vehicles WHERE slug = 'model-s-plaid-2026'
ON CONFLICT (vin) DO NOTHING;

INSERT INTO inventory (vehicle_id, vin, condition, odometer_miles, battery_soh_pct, paint_code, interior_code, wheel_code, actual_price_cents, showroom_code, status, notes)
SELECT id, '5YJ3E1EB5PF669973', 'pre_owned', 22522, 95.40, 'SOLID_BLACK', 'BLACK_WHITE', 'STD_AERO', 3630000, 'TX-AUS', 'available', '2023 Certified Pre-Owned with Acceleration Boost & Cold Weather Feature'
FROM vehicles WHERE slug = 'model-3-cpo-2023'
ON CONFLICT (vin) DO NOTHING;
