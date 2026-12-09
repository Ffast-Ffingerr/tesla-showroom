# Deployment checklist

## Required before deployment
- Push the full project folder to GitHub (including `config/`, `middleware/`, `routes/`, `services/`, `migrations/`, and `public/`).
- Create the Render Blueprint from the repository and confirm the PostgreSQL database is provisioned.
- Confirm Render generated `SESSION_SECRET`, `CSRF_SECRET`, and `COOKIE_SECRET`.
- Set `APP_BASE_URL` to the final HTTPS domain.
- Add Stripe publishable/secret/webhook keys and/or PayPal sandbox/live credentials.
- Configure SMTP if transactional email is required.

## Verify after deployment
- Confirm the service health check succeeds and `/` loads.
- Confirm `/api/csrf-token`, `/api/vehicles`, and `/api/accessories` respond.
- Test registration, login, cart persistence, appointment booking, checkout, and webhook delivery in sandbox.
- Verify order status changes only after a valid payment webhook.
- Do not enable live payments until test transactions, refunds, tax, delivery and legal pages have been reviewed.

## Validation limits
The project was statically checked and its local relative imports were resolved. Dependency installation did not complete in this environment, and no PostgreSQL instance, payment credentials, SMTP account, Render deployment, or live payment test was available. Treat this as deployment-prepared source, not a verified production launch.
