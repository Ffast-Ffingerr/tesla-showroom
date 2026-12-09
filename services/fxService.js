const SUPPORTED_CURRENCIES = {
  USD: { symbol: '$', locale: 'en-US', zeroDecimal: false },
  CAD: { symbol: 'CA$', locale: 'en-CA', zeroDecimal: false },
  EUR: { symbol: '€', locale: 'de-DE', zeroDecimal: false },
  GBP: { symbol: '£', locale: 'en-GB', zeroDecimal: false },
  AUD: { symbol: 'A$', locale: 'en-AU', zeroDecimal: false },
  CHF: { symbol: 'CHF ', locale: 'de-CH', zeroDecimal: false },
  BRL: { symbol: 'R$', locale: 'pt-BR', zeroDecimal: false },
  CNY: { symbol: '¥', locale: 'zh-CN', zeroDecimal: false },
};

const FALLBACK_RATES = {
  USD: 1,
  AUD: 1.5225,
  BRL: 5.7035,
  CAD: 1.4269,
  CHF: 0.8539,
  CNY: 6.6706,
  EUR: 0.9259,
  GBP: 0.7723,
};

let cache = { fetchedAt: 0, date: '2026-12-04', rates: { ...FALLBACK_RATES } };

async function getRates() {
  const now = Date.now();
  if (now - cache.fetchedAt < 3600 * 1000) {
    return cache;
  }
  try {
    const symbols = Object.keys(SUPPORTED_CURRENCIES).filter((c) => c !== 'USD').join(',');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(`https://api.frankfurter.dev/v1/latest?base=USD&symbols=${symbols}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (resp.ok) {
      const data = await resp.json();
      cache = {
        fetchedAt: now,
        date: data.date,
        rates: { USD: 1, ...data.rates },
      };
    }
  } catch (err) {
    console.warn('FX fetch fell back to cached rates:', err.message);
  }
  return cache;
}

async function convertFromUsdCents(usdCents, targetCurrency = 'USD') {
  const code = SUPPORTED_CURRENCIES[targetCurrency] ? targetCurrency : 'USD';
  const { rates, date } = await getRates();
  const rate = rates[code] || 1;
  const convertedCents = Math.round(usdCents * rate);
  return {
    currency: code,
    rate,
    rateDate: date,
    amountCents: convertedCents,
  };
}

module.exports = { SUPPORTED_CURRENCIES, getRates, convertFromUsdCents };
