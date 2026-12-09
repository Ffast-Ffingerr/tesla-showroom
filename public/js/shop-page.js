(() => {
  'use strict';

  const grid = document.getElementById('shop-grid');
  const groupFilter = document.getElementById('shop-group');
  const modelFilter = document.getElementById('shop-model');
  const searchInput = document.getElementById('shop-q');

  if (!grid || !groupFilter || !modelFilter || !searchInput || !window.ShowroomAPI) return;

  async function loadShop() {
    try {
      grid.textContent = 'Loading accessories...';

      const qs = new URLSearchParams();
      if (groupFilter.value) qs.set('group', groupFilter.value);
      if (modelFilter.value) qs.set('model', modelFilter.value);

      const q = searchInput.value.trim();
      if (q) qs.set('q', q);

      const { accessories = [] } = await window.ShowroomAPI.request(
        `/api/accessories?${qs.toString()}`
      );

      grid.innerHTML = accessories.map((a) => `
        <article class="sr-card">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
            <span class="${a.is_genuine_oem ? 'sr-badge-oem' : 'sr-badge-3p'}">${a.is_genuine_oem ? 'Genuine Tesla Product' : 'Third-Party Compatible'}</span>
            <small class="sr-muted">Stock: ${a.stock_qty}</small>
          </div>
          <h3 style="margin:12px 0 6px;">${a.name}</h3>
          <p class="sr-muted" style="font-size:13px;">${a.description}</p>
          <p style="font-size:18px;"><strong>${window.ShowroomAPI.formatMoney(a.price_cents)}</strong> ${a.price_verified ? '' : '<small class="sr-muted">(Verify Price)</small>'}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="sr-btn sr-btn-primary quick-add" data-id="${a.id}" ${a.stock_qty < 1 ? 'disabled' : ''}>Add to Cart</button>
            <a class="sr-btn sr-btn-outline" href="/accessory-details.html?slug=${encodeURIComponent(a.slug)}">Details &amp; Reviews</a>
          </div>
        </article>`).join('') || '<p>No accessories found.</p>';

      grid.querySelectorAll('.quick-add').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await window.ShowroomAPI.request('/api/cart/items', {
              method: 'POST',
              body: JSON.stringify({
                itemType: 'accessory',
                accessoryId: btn.dataset.id,
                quantity: 1
              })
            });
            window.dispatchEvent(new Event('sr:cart-updated'));
            btn.textContent = 'Added';
          } catch (error) {
            console.error('Unable to add accessory to cart:', error);
            btn.disabled = false;
            btn.textContent = 'Try Again';
          }
        });
      });
    } catch (error) {
      console.error('Unable to load accessories:', error);
      grid.textContent = 'Unable to load accessories. Please refresh and try again.';
    }
  }

  groupFilter.addEventListener('change', loadShop);
  modelFilter.addEventListener('change', loadShop);
  searchInput.addEventListener('input', loadShop);
  window.addEventListener('sr:currency-changed', loadShop);
  loadShop();
})();
