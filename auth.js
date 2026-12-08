const argon2 = require('argon2');
const { pool } = require('../config/db');

async function hashPassword(password) {
  return argon2.hash(password, { type: argon2.argon2id });
}

async function verifyPassword(hash, password) {
  return argon2.verify(hash, password);
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

async function attachUserContext(req, _res, next) {
  if (!req.session || !req.session.userId) return next();
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.country_code, u.preferred_currency,
              a.role AS admin_role, a.permissions AS admin_permissions
       FROM users u
       LEFT JOIN administrators a ON a.user_id = u.id
       WHERE u.id = $1 AND u.is_active = true`,
      [req.session.userId]
    );
    if (rows[0]) {
      req.user = rows[0];
    } else {
      req.session.userId = null;
    }
  } catch (err) {
    return next(err);
  }
  return next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  return next();
}

function requireAdmin(allowedRoles = ['super_admin', 'inventory_manager', 'sales_ops', 'support_agent']) {
  return (req, res, next) => {
    if (!req.user || !req.user.admin_role) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }
    if (!allowedRoles.includes(req.user.admin_role)) {
      return res.status(403).json({ error: 'Insufficient role permissions.' });
    }
    return next();
  };
}

module.exports = {
  hashPassword,
  verifyPassword,
  regenerateSession,
  attachUserContext,
  requireAuth,
  requireAdmin,
};
