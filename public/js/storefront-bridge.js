document.addEventListener('DOMContentLoaded', async () => {
  await window.ShowroomAPI.loadRates();

  if (!localStorage.getItem('sr_cookie_consent')) {
    const bar = document.createElement('div');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Cookie Consent');
    bar.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:9500;background:#141418;border-top:1px solid #303238;padding:12px 24px;display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:13px;color:#fff;';
    bar.innerHTML = `
      <span>We use essential session and security cookies for cart, authentication, and payment verification. <a href="/privacy.html" style="color:#d0d1d2;">Privacy Policy</a></span>
      <button class="sr-btn sr-btn-primary" id="sr-accept-cookies">Accept Essential Cookies</button>
    `;
    document.body.appendChild(bar);
    document.getElementById('sr-accept-cookies').addEventListener('click', () => {
      localStorage.setItem('sr_cookie_consent', 'accepted');
      bar.remove();
    });
  }

  try {
    const { promotions } = await window.ShowroomAPI.request('/api/promotions/active');
    const ribbonTarget = document.getElementById('sr-promo-mount');
    if (ribbonTarget && promotions.length > 0) {
      const vehPromo = promotions.find((p) => p.applies_to === 'vehicle');
      const aptPromo = promotions.find((p) => p.applies_to === 'appointment');
      const parts = [];
      if (vehPromo) parts.push(`${vehPromo.discount_percent}% OFF Eligible Vehicles`);
      if (aptPromo) parts.push(`${aptPromo.discount_percent}% OFF Showroom Appointments`);
      ribbonTarget.innerHTML = `<div class="sr-promo-ribbon"><strong>Christmas Showroom Event:</strong> ${parts.join(' &bull; ')} — Server-verified at checkout.</div>`;
    }
  } catch (_) {}

  const toastStack = document.createElement('div');
  toastStack.className = 'sr-toast-stack';
  document.body.appendChild(toastStack);

  const seenIds = new Set(JSON.parse(sessionStorage.getItem('sr_seen_notifs') || '[]'));
  try {
    const { notifications } = await window.ShowroomAPI.request('/api/account/notifications');
    for (const n of notifications.slice(0, 3)) {
      if (!n.is_read && !seenIds.has(n.id)) {
        seenIds.add(n.id);
        const el = document.createElement('div');
        el.className = 'sr-toast';
        el.innerHTML = `<strong>${n.title}</strong><div style="font-size:12px;color:#d0d1d2;margin-top:4px;">${n.message}</div>`;
        toastStack.appendChild(el);
        setTimeout(() => el.remove(), 6500);
      }
    }
    sessionStorage.setItem('sr_seen_notifs', JSON.stringify([...seenIds]));
  } catch (_) {}

  const curSel = document.getElementById('sr-currency-select');
  if (curSel) {
    curSel.value = window.ShowroomAPI.getCurrency();
    curSel.addEventListener('change', (e) => window.ShowroomAPI.setCurrency(e.target.value));
  }
});
