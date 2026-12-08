window.ShowroomAPI = (() => {
  let csrfToken = null;
  let fxRates = { USD: 1 };
  let activeCurrency = localStorage.getItem('sr_currency') || 'USD';

  async function ensureCsrf() {
    if (csrfToken) return csrfToken;
    const res = await fetch('/api/csrf-token', { credentials: 'include' });
    const data = await res.json();
    csrfToken = data.csrfToken;
    return csrfToken;
  }

  async function request(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      headers['x-csrf-token'] = await ensureCsrf();
    }
    const res = await fetch(url, { ...options, method, headers, credentials: 'include' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(typeof data.error === 'string' ? data.error : 'Request failed');
    }
    return data;
  }

  async function loadRates() {
    try {
      const data = await request('/api/fx/rates');
      fxRates = data.rates || { USD: 1 };
    } catch (_) {}
    return fxRates;
  }

  function formatMoney(usdCents, currencyOverride) {
    const cur = currencyOverride || activeCurrency || 'USD';
    const rate = currencyOverride ? 1 : (fxRates[cur] || 1);
    const amount = (Number(usdCents) * rate) / 100;
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(amount);
  }

  function setCurrency(cur) {
    activeCurrency = cur;
    localStorage.setItem('sr_currency', cur);
    window.dispatchEvent(new CustomEvent('sr:currency-changed', { detail: cur }));
  }

  function getCurrency() {
    return activeCurrency;
  }

  return { request, loadRates, formatMoney, setCurrency, getCurrency };
})();
