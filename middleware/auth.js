const argon2 = require('argon2');
const { pool } = require('../config/db');

async function hashPassword(password) { return argon2.hash(password, { type: argon2.argon2id }); }
async function verifyPassword(hash, password) {
  try { return await argon2.verify(hash, password); } catch { return false; }
}
function regenerateSession(req) {
  return new Promise((resolve, reject) => req.session.regenerate((err) => err ? reject(err) : resolve()));
}
async function attachUserContext(req, _res, next) {
  try {
    if (req.session?.userId) {
      const { rows } = await pool.query(
        `SELECT u.id, u.email, u.first_name, u.last_name, u.country_code, u.preferred_currency,
                a.role AS admin_role
         FROM users u LEFT JOIN administrators a ON a.user_id = u.id
         WHERE u.id = $1 AND u.is_active = true`, [req.session.userId]
      );
      req.user = rows[0] || null;
      if (!req.user) delete req.session.userId;
    }
    next();
  } catch (err) { next(err); }
}
function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  next();
}
function requireAdmin(allowedRoles) {
  return (req, res, next) => {
    if (!req.user?.admin_role) return res.status(403).json({ error: 'Administrator access required.' });
    if (Array.isArray(allowedRoles) && allowedRoles.length && !allowedRoles.includes(req.user.admin_role)) {
      return res.status(403).json({ error: 'Insufficient administrator permissions.' });
    }
    next();
  };
}
module.exports = { hashPassword, verifyPassword, regenerateSession, attachUserContext, requireAuth, requireAdmin };
