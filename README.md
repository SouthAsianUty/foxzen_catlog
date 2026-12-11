# Foxzen Digital — Live Digital Subscriptions Storefront

A full-stack digital storefront built for **Foxzen Digital** inspired by `qamify.co`, featuring real-time product & stock syncing with `@Qamify_bot`, a built-in custom pricing & details Admin Panel (INR & USD), BharatPe UPI QR & Binance Pay checkout, and customer order tracking.

## Quick Start (Local)
```bash
npm install
npm start
```
- **Storefront**: `http://localhost:3000`
- **Admin Panel**: `http://localhost:3000/admin`
- **Health Check**: `http://localhost:3000/health`

## Deploy Live on Railway
1. Push this repository to GitHub.
2. Open [railway.com](https://railway.com) → **New Project → Deploy from GitHub Repo** → select this repository.
3. Railway automatically detects Node.js + `railway.json` (`node server.js`, healthcheck `/health`).
4. **Generate Domain**: Go to Service → **Settings → Networking → Generate Domain** to get your live HTTPS URL (or attach your custom domain).
5. **Recommended Environment Variables** (Service → **Variables**):
   - `ADMIN_USERNAME` = `admin` (or your choice)
   - `ADMIN_PASSWORD` = *(set a strong password!)*
   - `SESSION_SECRET` = *(any long random string)*
   - `DATA_DIR` = `/app/data`
6. **Persist Orders & Future Price Edits Across Redeploys**:
   - In your Railway service → **Volumes → + Add Volume** → Mount Path: `/app/data`
   - On first boot, all 56 saved custom product prices from `seed/overrides.json` are automatically loaded into `/app/data/overrides.json`!
