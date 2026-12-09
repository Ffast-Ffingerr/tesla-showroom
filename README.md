# Tesla Showroom — full-stack storefront

Node.js 20+, Express, PostgreSQL, Stripe and PayPal showroom application.

## Local setup
1. Install Node.js 20 or newer and PostgreSQL.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set a PostgreSQL `DATABASE_URL` plus three unique secrets of at least 16 characters.
4. Run `npm run migrate`.
5. Run `npm start` (or `npm run dev`) and open `http://localhost:3000`.
6. With the server running and database seeded, run `npm run test:smoke`.

## Render deployment
The included `render.yaml` provisions a Node web service and PostgreSQL database. Push this folder to a GitHub repository and create a Render Blueprint from that repository. Confirm the generated database plan is available to your account. Add payment-provider and SMTP credentials in Render Environment before enabling live checkout or email.

## Important launch checks
- Payment processing requires valid Stripe/PayPal credentials and verified webhook endpoints; test in sandbox before live mode.
- Configure SMTP, tax, delivery, legal policies, inventory, and regional settings before accepting orders.
- No real payment, external supplier integration, production migration, or hosted deployment has been executed as part of packaging.
