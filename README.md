# EV Showroom, Vehicle Sales & Accessories E-Commerce Platform

Complete Node.js + Express + PostgreSQL + Stripe + PayPal full-stack application covering all 27 storefront, account, checkout, appointment, and RBAC administration pages.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
3. Run PostgreSQL migrations:
   ```bash
   npm run migrate
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Run the smoke test (with server running):
   ```bash
   npm run test:smoke
   ```

## Pre-Launch Notes
- No live server execution, database migration, payment capture, or production hosting was performed in this environment.
- Configure your own Stripe (`pk_test_`/`sk_test_`/`whsec_`) and PayPal Sandbox/Live credentials, SMTP settings, regional tax/delivery rules, and unverified merchandise prices in `.env` and `/admin.html` before launch.
