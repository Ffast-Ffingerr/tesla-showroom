(() => {
  'use strict';

  const list = document.getElementById('vehicles-list');
  const modelFilter = document.getElementById('v-filter-model');
  const conditionFilter = document.getElementById('v-filter-cond');

  if (!list || !modelFilter || !conditionFilter || !window.ShowroomAPI) return;

  async function loadVehicles() {
    try {
      list.textContent = 'Loading catalogue...';

      const qs = new URLSearchParams();
      if (modelFilter.value) qs.set('model', modelFilter.value);
      if (conditionFilter.value) qs.set('condition', conditionFilter.value);

      const { vehicles = [] } = await window.ShowroomAPI.request(
        `/api/vehicles?${qs.toString()}`
      );

      list.innerHTML = vehicles.map((v) => `
        <article class="sr-card">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="sr-pill">${v.condition.toUpperCase()} &bull; ${v.production_status.replace('_', ' ').toUpperCase()}</span>
            ${v.promotion ? `<span class="sr-badge-promo">${v.promotion.discountPercent}% OFF</span>` : ''}
          </div>
          <h2 style="margin:12px 0 4px;font-size:20px;">${v.model_year} ${v.model_family}</h2>
          <p class="sr-muted" style="margin:0 0 12px;">${v.trim_name}</p>
          <p style="font-size:13px;">EPA Range: <strong>${v.epa_range_miles} mi</strong> &bull; 0–60: <strong>${v.acceleration_0_60_sec || '—'} s</strong><br/>Drivetrain: ${v.drivetrain}<br/>Units Available: ${v.available_units}</p>
          <div style="border-top:1px solid rgba(255,255,255,0.1);padding-top:12px;margin-top:12px;">
            ${v.promotion
              ? `<div>Original: ${window.ShowroomAPI.formatMoney(v.base_price_cents)}</div>
                 <div style="color:#ff6b6f;">Savings: -${window.ShowroomAPI.formatMoney(v.promotion.discountCents)}</div>
                 <div style="font-size:19px;"><strong>Final: ${window.ShowroomAPI.formatMoney(v.promotion.finalPriceCents)}</strong></div>`
              : `<div style="font-size:19px;"><strong>${window.ShowroomAPI.formatMoney(v.base_price_cents)}</strong></div>`}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
            <a class="sr-btn sr-btn-primary" href="/vehicle-details.html?slug=${encodeURIComponent(v.slug)}">View Details</a>
            <a class="sr-btn sr-btn-outline" href="/design.html?slug=${encodeURIComponent(v.slug)}">Configure</a>
            <a class="sr-btn sr-btn-outline" href="/appointments.html?vehicle=${encodeURIComponent(v.id)}">Book Visit</a>
          </div>
        </article>`).join('') || '<p>No vehicles matched your filter.</p>';
    } catch (error) {
      console.error('Unable to load vehicles:', error);
      list.textContent = 'Unable to load vehicles. Please refresh and try again.';
    }
  }

  modelFilter.addEventListener('change', loadVehicles);
  conditionFilter.addEventListener('change', loadVehicles);
  window.addEventListener('sr:currency-changed', loadVehicles);
  loadVehicles();
})();
