const path = require('path');
const express = require('express');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);

const env = require('./config/env');
const { pool } = require('./config/db');
const { helmetMiddleware, apiLimiter, doubleCsrfProtection, generateCsrfToken } = require('./middleware/security');
const { attachUserContext } = require('./middleware/auth');

const webhookRoutes = require('./routes/webhooks');
const authRoutes = require('./routes/auth');
const catalogRoutes = require('./routes/catalog');
const { router: cartRoutes } = require('./routes/cart');
const appointmentRoutes = require('./routes/appointments');
const checkoutRoutes = require('./routes/checkout');
const accountRoutes = require('./routes/account');
const adminRoutes = require('./routes/admin');
const utilityRoutes = require('./routes/utility');

const app = express();
app.set('trust proxy', env.TRUST_PROXY);

app.use(helmetMiddleware);
app.use(compression());

app.use('/api/webhooks', webhookRoutes);

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(cookieParser(env.COOKIE_SECRET));

app.use(
  session({
    store: new PgSession({ pool, tableName: 'session' }),
    name: 'showroom.sid',
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

app.use(attachUserContext);
app.use('/api', apiLimiter);

app.get('/api/csrf-token', (req, res) => {
  const csrfToken = generateCsrfToken(req, res);
  res.json({ csrfToken });
});
app.use('/api', doubleCsrfProtection);

app.use('/api/auth', authRoutes);
app.use('/api', catalogRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/checkout', checkoutRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', utilityRoutes);

app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /api/\nSitemap: ${env.APP_BASE_URL}/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', (_req, res) => {
  const pages = [
    '', 'vehicles.html', 'vehicle-details.html', 'design.html', 'compare.html',
    'inventory.html', 'used-inventory.html', 'shop.html', 'accessory-details.html',
    'cart.html', 'appointments.html', 'demo-drive.html', 'delivery.html',
    'charging.html', 'energy.html', 'support.html', 'contact.html', 'privacy.html', 'terms.html',
  ];
  const urls = pages
    .map((p) => `<url><loc>${env.APP_BASE_URL}/${p}</loc><changefreq>weekly</changefreq></url>`)
    .join('');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
});

app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({ error: 'Invalid or expired CSRF token. Refresh page and retry.' });
  }
  return res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
});

module.exports = app;
