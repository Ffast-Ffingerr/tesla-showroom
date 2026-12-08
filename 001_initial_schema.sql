CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone_e164 TEXT,
  country_code CHAR(2) NOT NULL DEFAULT 'US',
  preferred_currency CHAR(3) NOT NULL DEFAULT 'USD',
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state_region TEXT,
  postal_code TEXT,
  reset_token_hash TEXT,
  reset_token_expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS administrators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'inventory_manager', 'sales_ops', 'support_agent')),
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS session (
  sid VARCHAR NOT NULL COLLATE "default" PRIMARY KEY,
  sess JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_session_expire ON session (expire);

CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  model_family TEXT NOT NULL CHECK (model_family IN ('Model 3', 'Model Y', 'Model S', 'Model X', 'Cybertruck', 'Other')),
  trim_name TEXT NOT NULL,
  model_year INTEGER NOT NULL,
  condition TEXT NOT NULL CHECK (condition IN ('new', 'used', 'pre_owned')),
  production_status TEXT NOT NULL DEFAULT 'active' CHECK (production_status IN ('active', 'final_inventory', 'discontinued_new')),
  base_price_cents BIGINT NOT NULL CHECK (base_price_cents >= 0),
  epa_range_miles INTEGER NOT NULL,
  acceleration_0_60_sec NUMERIC(4,2),
  top_speed_mph INTEGER,
  drivetrain TEXT NOT NULL,
  peak_hp INTEGER,
  battery_info TEXT NOT NULL,
  seating_capacity INTEGER NOT NULL DEFAULT 5,
  cargo_cu_ft NUMERIC(5,1),
  towing_lbs INTEGER DEFAULT 0,
  supercharging_max_kw INTEGER,
  warranty_summary TEXT NOT NULL,
  description TEXT NOT NULL,
  exterior_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  interior_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  specs_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery_estimate_text TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicle_configurations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  option_type TEXT NOT NULL CHECK (option_type IN ('paint', 'interior', 'wheels', 'software', 'tow_hitch', 'seating')),
  option_code TEXT NOT NULL,
  label TEXT NOT NULL,
  price_delta_cents BIGINT NOT NULL DEFAULT 0,
  range_delta_miles INTEGER NOT NULL DEFAULT 0,
  swatch_hex TEXT,
  image_url TEXT,
  is_available BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (vehicle_id, option_type, option_code)
);

CREATE TABLE IF NOT EXISTS inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  vin TEXT NOT NULL UNIQUE,
  condition TEXT NOT NULL CHECK (condition IN ('new', 'used', 'pre_owned')),
  odometer_miles INTEGER NOT NULL DEFAULT 0,
  battery_soh_pct NUMERIC(5,2),
  paint_code TEXT NOT NULL,
  interior_code TEXT NOT NULL,
  wheel_code TEXT NOT NULL,
  actual_price_cents BIGINT NOT NULL CHECK (actual_price_cents >= 0),
  showroom_code TEXT NOT NULL DEFAULT 'TX-AUS',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold', 'in_transit')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  parent_group TEXT NOT NULL CHECK (parent_group IN ('charging', 'interior', 'exterior', 'technology', 'merchandise')),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS accessories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES product_categories(id) ON DELETE RESTRICT,
  sku TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  compatible_models JSONB NOT NULL DEFAULT '[]'::jsonb,
  price_cents BIGINT NOT NULL CHECK (price_cents >= 0),
  price_verified BOOLEAN NOT NULL DEFAULT true,
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  is_genuine_oem BOOLEAN NOT NULL DEFAULT true,
  manufacturer_name TEXT NOT NULL DEFAULT 'Tesla OEM',
  variations JSONB NOT NULL DEFAULT '[]'::jsonb,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  related_skus JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS accessory_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  accessory_id UUID NOT NULL REFERENCES accessories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  verified_purchase BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (accessory_id, user_id)
);

CREATE TABLE IF NOT EXISTS promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  campaign_type TEXT NOT NULL CHECK (campaign_type IN ('christmas_vehicle', 'christmas_appointment', 'accessory_code')),
  discount_percent NUMERIC(5,2) NOT NULL CHECK (discount_percent > 0 AND discount_percent <= 100),
  applies_to TEXT NOT NULL CHECK (applies_to IN ('vehicle', 'appointment', 'accessory')),
  eligible_models JSONB NOT NULL DEFAULT '[]'::jsonb,
  eligible_skus JSONB NOT NULL DEFAULT '[]'::jsonb,
  excluded_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  conditions_text TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shopping_carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  session_token TEXT UNIQUE,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  promo_code TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id UUID NOT NULL REFERENCES shopping_carts(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('vehicle', 'accessory')),
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE CASCADE,
  inventory_id UUID REFERENCES inventory(id) ON DELETE SET NULL,
  accessory_id UUID REFERENCES accessories(id) ON DELETE CASCADE,
  selected_options JSONB NOT NULL DEFAULT '{}'::jsonb,
  variation_label TEXT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  fulfillment_group TEXT NOT NULL CHECK (fulfillment_group IN ('vehicle_delivery', 'parcel_shipping')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS showroom_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state_region TEXT NOT NULL,
  country_code CHAR(2) NOT NULL DEFAULT 'US',
  latitude NUMERIC(9,6) NOT NULL,
  longitude NUMERIC(9,6) NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'America/Chicago',
  appointment_fee_cents BIGINT NOT NULL DEFAULT 15000,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_ref TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  showroom_id UUID NOT NULL REFERENCES showroom_locations(id) ON DELETE RESTRICT,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  appointment_type TEXT NOT NULL CHECK (appointment_type IN ('vehicle_consultation', 'showroom_visit', 'test_drive', 'configuration_consultation', 'purchase_consultation')),
  time_slot TSTZRANGE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  original_fee_cents BIGINT NOT NULL,
  discount_cents BIGINT NOT NULL DEFAULT 0,
  final_fee_cents BIGINT NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  promotion_id UUID REFERENCES promotions(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'confirmed', 'completed', 'cancelled', 'refunded')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  EXCLUDE USING gist (showroom_id WITH =, time_slot WITH &&) WHERE (status IN ('pending_payment', 'confirmed'))
);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  order_kind TEXT NOT NULL CHECK (order_kind IN ('vehicle', 'accessory', 'combined')),
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'paid', 'processing', 'dispatched', 'delivered', 'cancelled', 'refunded')),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  fx_rate_from_usd NUMERIC(14,6) NOT NULL DEFAULT 1.000000,
  subtotal_cents BIGINT NOT NULL,
  discount_cents BIGINT NOT NULL DEFAULT 0,
  delivery_fee_cents BIGINT NOT NULL DEFAULT 0,
  tax_cents BIGINT NOT NULL DEFAULT 0,
  total_cents BIGINT NOT NULL,
  amount_due_now_cents BIGINT NOT NULL,
  is_deposit_order BOOLEAN NOT NULL DEFAULT false,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  shipping_address JSONB,
  vehicle_delivery_address JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('vehicle', 'accessory')),
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  inventory_id UUID REFERENCES inventory(id) ON DELETE SET NULL,
  accessory_id UUID REFERENCES accessories(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  configuration_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price_cents BIGINT NOT NULL,
  discount_cents BIGINT NOT NULL DEFAULT 0,
  line_total_cents BIGINT NOT NULL,
  fulfillment_group TEXT NOT NULL CHECK (fulfillment_group IN ('vehicle_delivery', 'parcel_shipping'))
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  provider TEXT NOT NULL CHECK (provider IN ('stripe', 'paypal')),
  provider_intent_id TEXT NOT NULL UNIQUE,
  provider_charge_id TEXT,
  method_brand TEXT,
  currency CHAR(3) NOT NULL,
  amount_cents BIGINT NOT NULL,
  refunded_cents BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('requires_payment', 'processing', 'succeeded', 'failed', 'refunded', 'partially_refunded')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  fulfillment_group TEXT NOT NULL CHECK (fulfillment_group IN ('vehicle_delivery', 'parcel_shipping')),
  delivery_method TEXT NOT NULL CHECK (delivery_method IN ('home_delivery', 'business_delivery', 'showroom_collection', 'standard_parcel', 'express_parcel')),
  carrier_or_hub TEXT,
  tracking_number TEXT,
  estimated_window TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'preparing', 'in_transit', 'ready_for_collection', 'delivered', 'exception')),
  destination_json JSONB NOT NULL,
  fee_cents BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  reference_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  topic TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider IN ('stripe', 'paypal')),
  external_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'processed', 'failed')),
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_event_id)
);

CREATE TABLE IF NOT EXISTS site_content (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
