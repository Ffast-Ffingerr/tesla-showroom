const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { parsePhoneNumberFromString } = require('libphonenumber-js');
const { pool } = require('../config/db');
const { hashPassword, verifyPassword, regenerateSession, requireAuth } = require('../middleware/auth');
const { authLimiter } = require('../middleware/security');
const { sendTransactionalEmail } = require('../services/emailService');
const env = require('../config/env');

const router = express.Router();

const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(10).max(128),
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  phone: z.string().min(5).max(30).optional(),
  countryCode: z.string().length(2).default('US'),
  preferredCurrency: z.string().length(3).default('USD'),
});

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    let phoneE164 = null;
    if (data.phone) {
      const parsedPhone = parsePhoneNumberFromString(data.phone, data.countryCode.toUpperCase());
      if (!parsedPhone || !parsedPhone.isValid()) {
        return res.status(400).json({ error: 'Invalid international telephone number for selected country.' });
      }
      phoneE164 = parsedPhone.number;
    }

    const passwordHash = await hashPassword(data.password);
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, first_name, last_name, phone_e164, country_code, preferred_currency)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, email, first_name, last_name, country_code, preferred_currency`,
      [data.email.toLowerCase(), passwordHash, data.firstName, data.lastName, phoneE164, data.countryCode.toUpperCase(), data.preferredCurrency.toUpperCase()]
    );

    await regenerateSession(req);
    req.session.userId = rows[0].id;
    return res.status(201).json({ user: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'An account with that email already exists.' });
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.errors });
    return next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const { rows } = await pool.query(
      `SELECT u.id, u.email, u.password_hash, u.first_name, u.last_name, u.is_active, a.role AS admin_role
       FROM users u
       LEFT JOIN administrators a ON a.user_id = u.id
       WHERE u.email = $1`,
      [email.toLowerCase()]
    );
    const user = rows[0];
    if (!user || !user.is_active || !(await verifyPassword(user.password_hash, password))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    await regenerateSession(req);
    req.session.userId = user.id;
    return res.json({
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        admin_role: user.admin_role || null,
      },
    });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.errors });
    return next(err);
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('showroom.sid');
    res.json({ ok: true });
  });
});

router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const { rowCount } = await pool.query(
      `UPDATE users SET reset_token_hash = $1, reset_token_expires_at = NOW() + INTERVAL '1 hour'
       WHERE email = $2 AND is_active = true`,
      [tokenHash, email.toLowerCase()]
    );

    if (rowCount > 0) {
      const resetUrl = `${env.APP_BASE_URL}/login.html?resetToken=${rawToken}`;
      await sendTransactionalEmail({
        to: email,
        subject: 'Password Reset Request',
        text: `Reset your showroom password here (valid 1 hour): ${resetUrl}`,
        html: `<p>Reset your showroom password here (valid 1 hour): <a href="${resetUrl}">${resetUrl}</a></p>`,
      });
    }
    return res.json({ message: 'If that email exists, a reset link has been sent.' });
  } catch (err) {
    return next(err);
  }
});

router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const { token, newPassword } = z.object({
      token: z.string().min(32),
      newPassword: z.string().min(10).max(128),
    }).parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const passwordHash = await hashPassword(newPassword);

    const { rowCount } = await pool.query(
      `UPDATE users
       SET password_hash = $1, reset_token_hash = NULL, reset_token_expires_at = NULL, updated_at = NOW()
       WHERE reset_token_hash = $2 AND reset_token_expires_at > NOW()`,
      [passwordHash, tokenHash]
    );
    if (rowCount === 0) return res.status(400).json({ error: 'Invalid or expired reset token.' });
    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
