window.ShowroomPages = {
  async initVehicleDetails(mountId) {
    const slug = new URLSearchParams(window.location.search).get('slug') || 'model-3-rwd-2026';
    const { vehicle, promotion } = await window.ShowroomAPI.request(`/api/vehicles/${slug}`);
    const el = document.getElementById(mountId);
    el.innerHTML = `
      <div class="sr-grid-2">
        <div class="sr-card">
          <img src="${(vehicle.exterior_images && vehicle.exterior_images[0]) || '/assets/images/placeholder-car.jpg'}" alt="${vehicle.model_family}" loading="lazy" style="width:100%;border-radius:4px;" />
          <p style="margin-top:10px;color:#9ea2a8;">${vehicle.description}</p>
        </div>
        <div class="sr-card">
          <h1>${vehicle.model_year} ${vehicle.model_family} — ${vehicle.trim_name}</h1>
          <p>Condition: <strong>${vehicle.condition.toUpperCase()}</strong> | Status: ${vehicle.production_status}</p>
          <p>EPA Range: <strong>${vehicle.epa_range_miles} mi</strong> | 0–60 mph: <strong>${vehicle.acceleration_0_60_sec || 'N/A'} s</strong></p>
          <p>Battery &amp; Charging: ${vehicle.battery_info}</p>
          <p>Warranty: ${vehicle.warranty_summary}</p>
          <div style="margin:16px 0;padding:12px;border:1px solid #303238;border-radius:4px;">
            <div>Original Price: ${window.ShowroomAPI.formatMoney(vehicle.base_price_cents)}</div>
            ${promotion ? `<div style="color:#ff6b6f;">${promotion.discountPercent}% Promotional Discount: -${window.ShowroomAPI.formatMoney(promotion.discountCents)}</div>
            <div style="font-size:20px;"><strong>Final Price: ${window.ShowroomAPI.formatMoney(promotion.finalPriceCents)}</strong> (You save ${window.ShowroomAPI.formatMoney(promotion.discountCents)})</div>` : ''}
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <a class="sr-btn sr-btn-primary" href="/vehicle-checkout.html" id="vd-buy-btn">Buy Now</a>
            <a class="sr-btn sr-btn-outline" href="/design.html?slug=${vehicle.slug}">Configure</a>
            <a class="sr-btn sr-btn-outline" href="/appointments.html?vehicle=${vehicle.id}">Book Appointment (50% Off)</a>
          </div>
        </div>
      </div>`;
    document.getElementById('vd-buy-btn').addEventListener('click', async (e) => {
      e.preventDefault();
      await window.ShowroomAPI.request('/api/cart/items', { method: 'POST', body: JSON.stringify({ itemType: 'vehicle', vehicleId: vehicle.id, quantity: 1 }) });
      window.location.href = '/vehicle-checkout.html';
    });
  },

  async initCompare(mountId) {
    const { vehicles } = await window.ShowroomAPI.request('/api/vehicles');
    const selected = vehicles.slice(0, 4);
    document.getElementById(mountId).innerHTML = `
      <table class="sr-table">
        <thead><tr><th>Model</th><th>Base Price</th><th>EPA Range</th><th>0–60 mph</th><th>Drivetrain</th><th>Towing</th></tr></thead>
        <tbody>${selected.map((v) => `
          <tr>
            <td><a href="/vehicle-details.html?slug=${v.slug}" style="color:#fff;">${v.model_family} ${v.trim_name}</a></td>
            <td>${window.ShowroomAPI.formatMoney(v.base_price_cents)}</td>
            <td>${v.epa_range_miles} mi</td>
            <td>${v.acceleration_0_60_sec || '—'} s</td>
            <td>${v.drivetrain}</td>
            <td>${v.towing_lbs || 0} lbs</td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  },

  async initUsedInventory(mountId) {
    const { inventory } = await window.ShowroomAPI.request('/api/inventory?condition=used_all');
    const el = document.getElementById(mountId);
    el.innerHTML = inventory.length ? `<div class="sr-grid-3">${inventory.map((i) => `
      <div class="sr-card">
        <h3>${i.model_year} ${i.model_family} — ${i.trim_name}</h3>
        <p>VIN: ${i.vin} | Odometer: ${i.odometer_miles.toLocaleString()} mi</p>
        <p>Range: ${i.epa_range_miles} mi | Price: <strong>${window.ShowroomAPI.formatMoney(i.actual_price_cents)}</strong></p>
        <a class="sr-btn sr-btn-primary" href="/vehicle-details.html?slug=${i.slug}">Inspect Vehicle</a>
      </div>`).join('')}</div>` : '<p>No used or certified pre-owned VINs currently listed. Check back or add inventory via Admin Dashboard.</p>';
  },

  async initAccessoryDetails(mountId) {
    const slug = new URLSearchParams(window.location.search).get('slug') || 'wall-connector';
    const { accessory, reviews, related } = await window.ShowroomAPI.request(`/api/accessories/${slug}`);
    const el = document.getElementById(mountId);
    el.innerHTML = `
      <div class="sr-grid-2">
        <div class="sr-card"><img src="${(accessory.images && accessory.images[0]) || '/assets/images/placeholder-acc.jpg'}" alt="${accessory.name}" loading="lazy" style="width:100%;" /></div>
        <div class="sr-card">
          <span class="${accessory.is_genuine_oem ? 'sr-badge-oem' : 'sr-badge-3p'}">${accessory.is_genuine_oem ? 'Genuine Tesla Product' : `Third-Party Compatible (${accessory.manufacturer_name})`}</span>
          <h1 style="margin-top:10px;">${accessory.name}</h1>
          <p>${accessory.description}</p>
          <p style="font-size:20px;"><strong>${window.ShowroomAPI.formatMoney(accessory.price_cents)}</strong> ${accessory.price_verified ? '' : '<small>(Unverified store estimate)</small>'}</p>
          <p>Stock Available: ${accessory.stock_qty}</p>
          <div style="display:flex;gap:10px;margin-top:12px;">
            <input id="acc-qty" type="number" min="1" max="${Math.max(1, accessory.stock_qty)}" value="1" class="sr-input" style="width:80px;" />
            <button id="acc-add-btn" class="sr-btn sr-btn-primary">Add to Cart</button>
          </div>
        </div>
      </div>
      <section class="sr-card" style="margin-top:24px;">
        <h3>Verified Purchaser Reviews (${reviews.length})</h3>
        ${reviews.map((r) => `<div style="border-top:1px solid #2b2d33;padding:8px 0;"><strong>${r.title}</strong> (${r.rating}/5) — ${r.first_name}<p>${r.body}</p></div>`).join('') || '<p>No verified reviews yet.</p>'}
      </section>
      <section style="margin-top:24px;"><h3>Related Products</h3><div class="sr-grid-3">${related.map((p) => `<div class="sr-card"><strong>${p.name}</strong><p>${window.ShowroomAPI.formatMoney(p.price_cents)}</p><a class="sr-btn sr-btn-outline" href="/accessory-details.html?slug=${p.slug}">View</a></div>`).join('')}</div></section>`;
    document.getElementById('acc-add-btn').addEventListener('click', async () => {
      await window.ShowroomAPI.request('/api/cart/items', { method: 'POST', body: JSON.stringify({ itemType: 'accessory', accessoryId: accessory.id, quantity: Number(document.getElementById('acc-qty').value) }) });
      window.location.href = '/cart.html';
    });
  },
};
