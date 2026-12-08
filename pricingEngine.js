const { pool } = require('../config/db');
const env = require('../config/env');

async function getActivePromotions(client = pool) {
  const { rows } = await client.query(
    `SELECT * FROM promotions
     WHERE is_active = true AND starts_at <= NOW() AND ends_at >= NOW()`
  );
  return rows;
}

function evaluateVehiclePromotion(vehicle, promotions) {
  const promo = promotions.find((p) => {
    if (p.applies_to !== 'vehicle') return false;
    const models = Array.isArray(p.eligible_models) ? p.eligible_models : [];
    const excluded = Array.isArray(p.excluded_ids) ? p.excluded_ids : [];
    if (excluded.includes(vehicle.id) || excluded.includes(vehicle.slug)) return false;
    return models.length === 0 || models.includes(vehicle.model_family);
  });
  return promo || null;
}

function evaluateAppointmentPromotion(vehicleModelFamily, promotions) {
  const promo = promotions.find((p) => {
    if (p.applies_to !== 'appointment') return false;
    const models = Array.isArray(p.eligible_models) ? p.eligible_models : [];
    return models.length === 0 || !vehicleModelFamily || models.includes(vehicleModelFamily);
  });
  return promo || null;
}

function calculateDeliveryFeeCents(method, countryCode = 'US', subtotalCents = 0) {
  switch (method) {
    case 'showroom_collection':
      return 0;
    case 'home_delivery':
      return countryCode === 'US' ? 120000 : 280000;
    case 'business_delivery':
      return countryCode === 'US' ? 95000 : 250000;
    case 'express_parcel':
      return 3500;
    case 'standard_parcel':
      return subtotalCents >= 15000 ? 0 : 1500;
    default:
      return 0;
  }
}

async function calculateCartSummary(cartId, options = {}, client = pool) {
  const promotions = await getActivePromotions(client);
  const { rows: items } = await client.query(
    `SELECT ci.*,
            v.slug AS vehicle_slug, v.model_family, v.trim_name, v.base_price_cents, v.exterior_images,
            inv.actual_price_cents AS inv_price_cents, inv.vin,
            a.sku, a.name AS accessory_name, a.price_cents AS acc_price_cents, a.images AS acc_images, a.stock_qty
     FROM cart_items ci
     LEFT JOIN vehicles v ON v.id = ci.vehicle_id
     LEFT JOIN inventory inv ON inv.id = ci.inventory_id
     LEFT JOIN accessories a ON a.id = ci.accessory_id
     WHERE ci.cart_id = $1
     ORDER BY ci.created_at ASC`,
    [cartId]
  );

  let vehicleSubtotalCents = 0;
  let vehicleDiscountCents = 0;
  let accessorySubtotalCents = 0;
  let accessoryDiscountCents = 0;

  const accessoryPromo = options.promoCode
    ? promotions.find((p) => p.applies_to === 'accessory' && p.code && p.code.toUpperCase() === options.promoCode.toUpperCase())
    : null;

  const detailedItems = [];

  for (const item of items) {
    if (item.item_type === 'vehicle' && item.vehicle_slug) {
      let unitPrice = Number(item.inv_price_cents || item.base_price_cents);
      const selectedCodes = Object.values(item.selected_options || {});
      if (selectedCodes.length > 0) {
        const { rows: cfgRows } = await client.query(
          `SELECT COALESCE(SUM(price_delta_cents), 0) AS delta
           FROM vehicle_configurations
           WHERE vehicle_id = $1 AND option_code = ANY($2::text[]) AND is_available = true`,
          [item.vehicle_id, selectedCodes]
        );
        unitPrice += Number(cfgRows[0].delta || 0);
      }
      const lineGross = unitPrice * item.quantity;
      const promo = evaluateVehiclePromotion({ id: item.vehicle_id, slug: item.vehicle_slug, model_family: item.model_family }, promotions);
      const lineDiscount = promo ? Math.round(lineGross * (Number(promo.discount_percent) / 100)) : 0;

      vehicleSubtotalCents += lineGross;
      vehicleDiscountCents += lineDiscount;

      detailedItems.push({
        id: item.id,
        itemType: 'vehicle',
        fulfillmentGroup: 'vehicle_delivery',
        title: `${item.model_family} — ${item.trim_name}`,
        image: (item.exterior_images && item.exterior_images[0]) || '/assets/images/placeholder-car.jpg',
        quantity: item.quantity,
        unitPriceCents: unitPrice,
        discountCents: lineDiscount,
        lineTotalCents: lineGross - lineDiscount,
        promoApplied: promo ? `${promo.discount_percent}% OFF (${promo.name})` : null,
        selectedOptions: item.selected_options,
        vin: item.vin || null,
      });
    } else if (item.item_type === 'accessory' && item.sku) {
      const unitPrice = Number(item.acc_price_cents);
      const lineGross = unitPrice * item.quantity;
      let lineDiscount = 0;
      if (accessoryPromo) {
        const eligibleSkus = Array.isArray(accessoryPromo.eligible_skus) ? accessoryPromo.eligible_skus : [];
        if (eligibleSkus.length === 0 || eligibleSkus.includes(item.sku)) {
          lineDiscount = Math.round(lineGross * (Number(accessoryPromo.discount_percent) / 100));
        }
      }
      accessorySubtotalCents += lineGross;
      accessoryDiscountCents += lineDiscount;

      detailedItems.push({
        id: item.id,
        itemType: 'accessory',
        fulfillmentGroup: 'parcel_shipping',
        title: item.accessory_name,
        image: (item.acc_images && item.acc_images[0]) || '/assets/images/placeholder-acc.jpg',
        quantity: item.quantity,
        unitPriceCents: unitPrice,
        discountCents: lineDiscount,
        lineTotalCents: lineGross - lineDiscount,
        variationLabel: item.variation_label,
        stockQty: item.stock_qty,
      });
    }
  }

  const country = options.countryCode || 'US';
  const vehicleDeliveryFeeCents = vehicleSubtotalCents > 0
    ? calculateDeliveryFeeCents(options.vehicleDeliveryMethod || 'showroom_collection', country, vehicleSubtotalCents)
    : 0;
  const accessoryShippingFeeCents = accessorySubtotalCents > 0
    ? calculateDeliveryFeeCents(options.accessoryShippingMethod || 'standard_parcel', country, accessorySubtotalCents - accessoryDiscountCents)
    : 0;

  const subtotalCents = vehicleSubtotalCents + accessorySubtotalCents;
  const discountCents = vehicleDiscountCents + accessoryDiscountCents;
  const deliveryFeeCents = vehicleDeliveryFeeCents + accessoryShippingFeeCents;
  const taxableCents = Math.max(0, subtotalCents - discountCents);
  const taxCents = Math.round(taxableCents * (env.DEFAULT_TAX_RATE_BPS / 10000));
  const totalCents = taxableCents + deliveryFeeCents + taxCents;

  return {
    items: detailedItems,
    hasVehicles: vehicleSubtotalCents > 0,
    hasAccessories: accessorySubtotalCents > 0,
    subtotalCents,
    discountCents,
    vehicleDiscountCents,
    accessoryDiscountCents,
    deliveryFeeCents,
    vehicleDeliveryFeeCents,
    accessoryShippingFeeCents,
    taxCents,
    totalCents,
    savingsCents: discountCents,
  };
}

module.exports = {
  getActivePromotions,
  evaluateVehiclePromotion,
  evaluateAppointmentPromotion,
  calculateDeliveryFeeCents,
  calculateCartSummary,
};
