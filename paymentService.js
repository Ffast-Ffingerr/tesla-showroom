const Stripe = require('stripe');
const {
  Client,
  Environment,
  OrdersController,
  PaymentsController,
  CheckoutPaymentIntent,
} = require('@paypal/paypal-server-sdk');
const env = require('../config/env');

const stripe = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;

let paypalClient = null;
let ordersController = null;
let paymentsController = null;

if (env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET) {
  paypalClient = new Client({
    clientCredentialsAuthCredentials: {
      oAuthClientId: env.PAYPAL_CLIENT_ID,
      oAuthClientSecret: env.PAYPAL_CLIENT_SECRET,
    },
    environment: env.PAYPAL_ENV === 'live' ? Environment.Production : Environment.Sandbox,
  });
  ordersController = new OrdersController(paypalClient);
  paymentsController = new PaymentsController(paypalClient);
}

function toPayPalDecimal(amountCents, currency) {
  const zeroDecimals = ['JPY'];
  if (zeroDecimals.includes(currency)) return String(Math.round(amountCents));
  return (amountCents / 100).toFixed(2);
}

async function createStripePaymentIntent({ amountCents, currency = 'USD', metadata = {}, idempotencyKey }) {
  if (!stripe) throw new Error('Stripe is not configured on the server.');
  return stripe.paymentIntents.create(
    {
      amount: amountCents,
      currency: currency.toLowerCase(),
      automatic_payment_methods: { enabled: true, allow_redirects: 'always' },
      metadata,
    },
    idempotencyKey ? { idempotencyKey } : undefined
  );
}

async function refundStripePayment({ paymentIntentId, amountCents, reason = 'requested_by_customer' }) {
  if (!stripe) throw new Error('Stripe is not configured on the server.');
  return stripe.refunds.create({
    payment_intent: paymentIntentId,
    amount: amountCents,
    reason,
  });
}

async function createPayPalOrder({ amountCents, currency = 'USD', referenceId, description, idempotencyKey }) {
  if (!ordersController) throw new Error('PayPal is not configured on the server.');
  const { result } = await ordersController.createOrder({
    body: {
      intent: CheckoutPaymentIntent.Capture,
      purchaseUnits: [
        {
          referenceId,
          description: description.slice(0, 120),
          amount: {
            currencyCode: currency.toUpperCase(),
            value: toPayPalDecimal(amountCents, currency.toUpperCase()),
          },
        },
      ],
    },
    paypalRequestId: idempotencyKey || `create-${referenceId}-${Date.now()}`,
  });
  return result;
}

async function capturePayPalOrder(paypalOrderId) {
  if (!ordersController) throw new Error('PayPal is not configured on the server.');
  const { result } = await ordersController.captureOrder({
    id: paypalOrderId,
    paypalRequestId: `capture-${paypalOrderId}`,
  });
  return result;
}

async function refundPayPalCapture({ captureId, amountCents, currency = 'USD', note }) {
  if (!paymentsController) throw new Error('PayPal is not configured on the server.');
  const { result } = await paymentsController.capturesRefund({
    captureId,
    body: {
      amount: {
        currencyCode: currency.toUpperCase(),
        value: toPayPalDecimal(amountCents, currency.toUpperCase()),
      },
      noteToPayer: note || 'Showroom refund processed',
    },
    paypalRequestId: `refund-${captureId}-${Date.now()}`,
  });
  return result;
}

async function verifyPayPalWebhook(headers, rawBodyString) {
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET || !env.PAYPAL_WEBHOOK_ID) {
    throw new Error('PayPal webhook credentials missing.');
  }
  const baseUrl = env.PAYPAL_ENV === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';

  const authResp = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!authResp.ok) throw new Error('Failed to fetch PayPal OAuth token');
  const { access_token: accessToken } = await authResp.json();

  const payloadBody = `{
    "auth_algo": ${JSON.stringify(headers['paypal-auth-algo'] || '')},
    "cert_url": ${JSON.stringify(headers['paypal-cert-url'] || '')},
    "transmission_id": ${JSON.stringify(headers['paypal-transmission-id'] || '')},
    "transmission_sig": ${JSON.stringify(headers['paypal-transmission-sig'] || '')},
    "transmission_time": ${JSON.stringify(headers['paypal-transmission-time'] || '')},
    "webhook_id": ${JSON.stringify(env.PAYPAL_WEBHOOK_ID)},
    "webhook_event": ${rawBodyString}
  }`;

  const verifyResp = await fetch(`${baseUrl}/v1/notifications/verify-webhook-signature`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: payloadBody,
  });
  if (!verifyResp.ok) return false;
  const verifyData = await verifyResp.json();
  return verifyData.verification_status === 'SUCCESS';
}

module.exports = {
  stripe,
  createStripePaymentIntent,
  refundStripePayment,
  createPayPalOrder,
  capturePayPalOrder,
  refundPayPalCapture,
  verifyPayPalWebhook,
};
