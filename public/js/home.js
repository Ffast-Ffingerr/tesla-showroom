async function renderHome() {
  const vehicleGrid = document.getElementById('home-vehicles-grid');
  const accessoryGrid = document.getElementById('home-acc-grid');

  async function loadVehicles() {
    try {
      const { vehicles } = await window.ShowroomAPI.request('/api/vehicles');

      if (!Array.isArray(vehicles)) {
        throw new Error('Invalid vehicle data received.');
      }

      vehicleGrid.innerHTML = vehicles.slice(0, 6).map((v) => `
        <article class="sr-card">
          ${v.promotion ? `<span class="sr-badge-promo">${v.promotion.discountPercent}% OFF XMAS</span>` : ''}
          <h3 style="margin:10px 0 4px;">${v.model_year} ${v.model_family}</h3>
          <div class="sr-muted" style="font-size:13px;margin-bottom:10px;">${v.trim_name}</div>
          <p style="font-size:14px;">Range: <strong>${v.epa_range_miles} mi</strong> | 0–60: <strong>${v.acceleration_0_60_sec || '—'} s</strong></p>
          <div style="margin:12px 0;">
            ${v.promotion
              ? `<div class="sr-muted" style="text-decoration:line-through;font-size:13px;">${window.ShowroomAPI.formatMoney(v.base_price_cents)}</div>
                 <div style="font-size:18px;"><strong>${window.ShowroomAPI.formatMoney(v.promotion.finalPriceCents)}</strong></div>`
              : `<div style="font-size:18px;"><strong>${window.ShowroomAPI.formatMoney(v.base_price_cents)}</strong></div>`}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a href="/vehicle-details.html?slug=${encodeURIComponent(v.slug)}" class="sr-btn sr-btn-primary">Details</a>
            <a href="/design.html?slug=${encodeURIComponent(v.slug)}" class="sr-btn sr-btn-outline">Configure</a>
          </div>
        </article>`).join('') || '<p>No vehicles are currently available.</p>';
    } catch (error) {
      console.error('Vehicle loading failed:', error);
      vehicleGrid.textContent = 'Unable to load vehicles. Please refresh and try again.';
    }
  }

  async function loadAccessories() {
    try {
      const { accessories } = await window.ShowroomAPI.request('/api/accessories');

      if (!Array.isArray(accessories)) {
        throw new Error('Invalid accessory data received.');
      }

      accessoryGrid.innerHTML = accessories.slice(0, 3).map((a) => `
        <article class="sr-card">
          <span class="${a.is_genuine_oem ? 'sr-badge-oem' : 'sr-badge-3p'}">${a.is_genuine_oem ? 'Genuine Tesla OEM' : 'Third-Party Compatible'}</span>
          <h3 style="margin:10px 0 6px;">${a.name}</h3>
          <p class="sr-muted" style="font-size:13px;">${a.description || ''}</p>
          <p><strong>${window.ShowroomAPI.formatMoney(a.price_cents)}</strong></p>
          <a href="/accessory-details.html?slug=${encodeURIComponent(a.slug)}" class="sr-btn sr-btn-outline">View Product</a>
        </article>`).join('') || '<p>No accessories are currently available.</p>';
    } catch (error) {
      console.error('Accessory loading failed:', error);
      accessoryGrid.textContent = 'Unable to load accessories. Please refresh and try again.';
    }
  }

  await Promise.all([loadVehicles(), loadAccessories()]);
}

document.addEventListener('DOMContentLoaded', renderHome);
window.addEventListener('sr:currency-changed', renderHome);
