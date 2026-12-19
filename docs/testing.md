# OpsPulse Testing & QA Report

## Testing Strategy

OpsPulse uses isolated automated test suites for both backend and frontend:

- **Backend (`server`):** Jest + Supertest against an in-memory MongoDB 8.0.12 instance (`mongodb-memory-server-core`). Development and production databases are never touched during automated tests.
- **Frontend (`client`):** Vitest + React Testing Library (`jsdom`) with mocked Axios API responses.

## Test Environment Setup

- **Node.js:** 22.13+
- **Backend tests:** `cd server && npm test`
- **Frontend tests:** `cd client && npm test`
- **Frontend production build:** `cd client && npm run build`
- **Dependency audit:** `npm audit --omit=dev` in `server` and `client`

## Automated Test Coverage by Module

### Backend (`9 suites, 61 tests passed, 0 failed, 0 skipped`)

| Suite | Tests | Coverage |
| --- | --- | --- |
| `tests/auth.test.js` | 9 | Registration, login, duplicate email, invalid credentials, JWT/session expiration, logout, CSRF |
| `tests/services.test.js` | 9 | Service CRUD, duplicate name/environment rejection, search, pagination, cross-user isolation |
| `tests/logs.test.js` | 10 | API key auth, rotation, revocation, redaction, size limits, malformed metadata, cross-user isolation |
| `tests/alerts.test.js` | 10 | Rule CRUD, enable/disable, threshold boundaries, windowing, concurrency, duplicate prevention, lifecycle |
| `tests/incidents.test.js` | 8 | Auto/manual creation, deduplication, transitions, comments, timeline immutability, metrics, recovery |
| `tests/dashboard.test.js` | 5 | KPIs, empty DB, date-range validation, MTTA/MTTR, invalid timestamp exclusion, cross-user isolation |
| `tests/e2e-security.test.js` | 3 | Security headers, 503 DB unavailability guard, 17-step end-to-end incident workflow |
| `tests/health.test.js` | 5 | Health endpoint (200/503), 404 JSON, malformed JSON, error sanitization |
| `tests/env.test.js` | 2 | Environment variable validation and production HTTPS enforcement |

### Frontend (`6 files, 21 tests passed, 0 failed, 0 skipped`)

| File | Tests | Coverage |
| --- | --- | --- |
| `src/Auth.test.jsx` | 5 | Guest redirect, protected route restore, session expiry on focus, login/register validation |
| `src/services/Services.test.jsx` | 4 | Empty state, validation, duplicate 409, details, status update, delete, search/filter/sort |
| `src/logs/LogExplorer.test.jsx` | 3 | Filtering, lazy metadata fetch, API key confirmation and dismissal |
| `src/alerts/Alerts.test.jsx` | 3 | Rule live preview, creation payload, Alert Center evidence and lifecycle actions |
| `src/incidents/Incidents.test.jsx` | 2 | Metrics, filtering, manual creation, valid lifecycle transitions, notes, resolution |
| `src/dashboard/Dashboard.test.jsx` | 4 | Duration formatting, KPIs, MTTA/MTTR, date-range switching, empty state, error retry |

## Issues Identified & Fixed in Milestone 8

1. **HTTP Security Headers (`server/src/app.js`):** Added `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, and `Cross-Origin-Resource-Policy: same-site`.
2. **Database Unavailability Handling (`server/src/routes/index.js`, `server/src/routes/ingest.js`):** Added `db.isConnected()` guards so API and ingestion endpoints fail fast with HTTP `503` instead of buffering or returning `500` when MongoDB is disconnected.
3. **Service Health Map Lookup (`server/src/services/dashboard.js`):** Fixed `toCountMap()` to key by `String(row._id)` so `ObjectId` lookups in `serviceHealth` resolve in `O(1)` without falling back to linear scans.

## Known Limitations & Manual Verification

- No ESLint script is configured in `server/package.json` or `client/package.json`.
- Frontend tests mock Axios; live browser verification against running Express + MongoDB should be performed manually before final submission.
- Vite build emits a chunk-size advisory for `client/dist/assets/index-*.js` (~906 kB due to Recharts) without failing the build.
