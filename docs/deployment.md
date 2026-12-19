# OpsPulse Deployment Guide (Vercel + Render + MongoDB Atlas)

This guide describes how to deploy OpsPulse using **MongoDB Atlas** (database), **Render** (Express API), and **Vercel** (React + Vite frontend).

## 1. Database Setup — MongoDB Atlas

1. Create a MongoDB Atlas cluster (MongoDB 6.0+ / 8.0).
2. Create a database user with read/write access to the `opspulse` database.
3. Configure Network Access to allow Render's outbound IPs (or `0.0.0.0/0` during initial testing, then restrict as appropriate).
4. Copy the connection string:
   `mongodb+srv://<username>:<password>@<cluster-host>/opspulse?retryWrites=true&w=majority`

## 2. Backend Deployment — Render

Create a **Web Service** on Render connected to the GitHub repository:

- **Root Directory:** `server`
- **Build Command:** `npm ci`
- **Start Command:** `npm start` (runs `node src/server.js`)
- **Health Check Path:** `/api/health`

### Required Render Environment Variables

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | Provided automatically by Render (bound dynamically in `server.js`) |
| `MONGODB_URI` | Your MongoDB Atlas connection string |
| `JWT_SECRET` | Random secret (`>= 32` characters, e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
| `CLIENT_ORIGIN` | `https://incident-management-platform-bay.vercel.app` (exact Vercel frontend URL without trailing slash) |

Note: `server/src/server.js` automatically enables `app.set('trust proxy', 1)` when `NODE_ENV=production` so `express-rate-limit` accurately identifies client IPs behind Render's reverse proxy.

## 3. Frontend Deployment — Vercel (Same-Origin API Proxy)

Create a **Project** on Vercel connected to the GitHub repository:

- **Root Directory:** `client`
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

### Why Use a Vercel `/api` Proxy Rewrite

OpsPulse uses HTTP-only `SameSite=Lax` cookies scoped to `/api` and strict CSRF origin checks (`Origin === CLIENT_ORIGIN`). If the browser sends `/api/*` requests directly to a different domain (`*.onrender.com`), modern browsers may block `SameSite=Lax` cookies as third-party cookies.

Configuring a reverse-proxy rewrite in `client/vercel.json` keeps `/api/*` **same-origin** from the browser's perspective:

```json
{
  "rewrites": [
    { "source": "/api/(.*)", "destination": "https://opspulse-api-wzz1.onrender.com/api/$1" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

1. Deploy Render first to obtain your live backend URL.
2. Add the `/api/(.*)` rewrite rule above to `client/vercel.json` before `/(.*) -> /index.html`.
3. Set `CLIENT_ORIGIN` on Render to your exact Vercel URL (`https://incident-management-platform-bay.vercel.app`).
4. Deploy Vercel and verify `/api/health`, registration/login, **Launch Interactive Demo** (auto-seeds `demo@opspulse.com` on first launch if empty, or run `OPSPULSE_ALLOW_DEMO_SEED=1 npm run seed:demo`), cookie persistence on page refresh, and client-side routes (`/services`, `/incidents`, `/logs`, `/alerts`).
