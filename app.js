(() => {
  const NAV_LINKS = [
    { href: '/vehicles.html', label: 'Vehicles' },
    { href: '/design.html', label: 'Configure' },
    { href: '/inventory.html', label: 'New Inventory' },
    { href: '/used-inventory.html', label: 'Used' },
    { href: '/compare.html', label: 'Compare' },
    { href: '/shop.html', label: 'Accessories' },
    { href: '/charging.html', label: 'Charging' },
    { href: '/energy.html', label: 'Energy' },
    { href: '/appointments.html', label: 'Appointments' },
  ];

  function renderHeader() {
    const mount = document.getElementById('sr-header-mount');
    if (!mount) return;
    const currentPath = window.location.pathname;
    const linksHtml = NAV_LINKS.map(
      (l) => `<a href="${l.href}" class="${currentPath === l.href ? 'active' : ''}">${l.label}</a>`
    ).join('');

    mount.innerHTML = `
      <header class="sr-header">
        <div class="sr-header-inner">
          <a href="/index.html" class="sr-brand">EV<span>SHOWROOM</span></a>
          <nav class="sr-desktop-nav" id="sr-main-nav" aria-label="Primary Navigation">
            ${linksHtml}
            <a href="/support.html">Support</a>
            <a href="/account.html">Account</a>
          </nav>
          <div class="sr-header-tools">
            <select id="sr-currency-select" class="sr-select" aria-label="Currency" style="width:auto;padding:5px 8px;font-size:12px;">
              <option value="USD">USD $</option>
              <option value="CAD">CAD CA$</option>
              <option value="EUR">EUR €</option>
              <option value="GBP">GBP £</option>
              <option value="AUD">AUD A$</option>
              <option value="CHF">CHF</option>
              <option value="BRL">BRL R$</option>
              <option value="CNY">CNY ¥</option>
            </select>
            <a href="/cart.html" class="sr-cart-pill" aria-label="Shopping Cart">
              Cart <span class="sr-cart-count" id="sr-cart-count">0</span>
            </a>
            <button type="button" class="sr-mobile-toggle" id="sr-nav-toggle" aria-expanded="false" aria-label="Toggle Menu">Menu</button>
          </div>
        </div>
      </header>`;

    const toggle = document.getElementById('sr-nav-toggle');
    const nav = document.getElementById('sr-main-nav');
    if (toggle && nav) {
      toggle.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', String(open));
      });
    }
  }

  function renderFooter() {
    const mount = document.getElementById('sr-footer-mount');
    if (!mount) return;
    mount.innerHTML = `
      <footer class="sr-footer">
        <div class="sr-footer-grid">
          <div>
            <strong style="color:#fff;">Showroom</strong>
            <a href="/vehicles.html">All Vehicles</a>
            <a href="/design.html">Vehicle Configurator</a>
            <a href="/compare.html">Compare Models</a>
            <a href="/inventory.html">New Inventory</a>
            <a href="/used-inventory.html">Used &amp; Pre-Owned</a>
          </div>
          <div>
            <strong style="color:#fff;">Store &amp; Energy</strong>
            <a href="/shop.html">Accessories Store</a>
            <a href="/charging.html">Charging Equipment</a>
            <a href="/energy.html">Energy &amp; Backup</a>
            <a href="/fsd.html">Driver Assistance (FSD)</a>
            <a href="/cart.html">Unified Cart</a>
          </div>
          <div>
            <strong style="color:#fff;">Appointments &amp; Orders</strong>
            <a href="/appointments.html">Book Showroom Appointment</a>
            <a href="/demo-drive.html">Book Test Drive</a>
            <a href="/delivery.html">Delivery &amp; Collection</a>
            <a href="/order-tracking.html">Order Tracking</a>
            <a href="/account.html">Customer Dashboard</a>
          </div>
          <div>
            <strong style="color:#fff;">Company &amp; Legal</strong>
            <a href="/support.html">Customer Support</a>
            <a href="/contact.html">Contact Us</a>
            <a href="/privacy.html">Privacy Policy</a>
            <a href="/terms.html">Terms &amp; Conditions</a>
            <a href="/login.html">Sign In / Admin</a>
          </div>
        </div>
        <div style="text-align:center;border-top:1px solid rgba(255,255,255,0.08);padding-top:20px;">
          Independent EV Showroom &amp; Accessories Store. Not an official manufacturer-operated website unless expressly authorized. Tesla, Model 3, Model Y, Model S, Model X, and Cybertruck are trademarks of Tesla, Inc.
        </div>
      </footer>`;
  }

  async function refreshCartBadge() {
    const badge = document.getElementById('sr-cart-count');
    if (!badge || !window.ShowroomAPI) return;
    try {
      const cart = await window.ShowroomAPI.request('/api/cart');
      const totalQty = (cart.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
      badge.textContent = String(totalQty);
    } catch (_) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderHeader();
    renderFooter();
    refreshCartBadge();
    window.addEventListener('sr:cart-updated', refreshCartBadge);
  });
})();
