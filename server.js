require('dotenv').config();
const app = require('./server-app');
const env = require('./config/env');
const { pool } = require('./config/db');

const server = app.listen(env.PORT, () => {
  console.log(`Showroom server listening on port ${env.PORT} (${env.NODE_ENV})`);
});

async function shutdown(signal) {
  console.log(`${signal} received; shutting down gracefully`);
  server.close(async () => {
    try { await pool.end(); } finally { process.exit(0); }
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
