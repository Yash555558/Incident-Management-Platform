# OpsPulse development log

## 2026-12-19 | Milestone 1 | Foundation and project scaffolding

Initialized the OpsPulse MERN monorepo (`client/` and `server/`) with React, Vite, Tailwind CSS v4, Express, Mongoose, and Zod environment validation (`9b055bd`).

- Added backend scaffolding under `server/src/` (`app.js`, `server.js`, `config/env.js`, `config/database.js`, `middleware/errors.js`, `routes/index.js`, `controllers/health.js`, `services/health.js`) exposing `/api/health` with graceful shutdown and database status reporting.
- Added frontend scaffolding under `client/src/` (`main.jsx`, `App.jsx`, `useHealth.js`, `style.css`) with the Vite `/api` development proxy (`client/vite.config.js`).
- Added initial health endpoint tests (`server/tests/health.test.js`), `.env.example`, `.gitignore`, and project `README.md`.

## 2026-12-19 | Milestone 2 | JWT authentication and protected routes

Implemented user registration, login, logout, session validation, and protected frontend routes (`d13057a`).

- Added `User` and `Session` Mongoose models, Zod auth validators, auth service/controller/routes (`/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`), and `requireUser` middleware backed by `bcrypt` password hashing, HS256 JWTs in HTTP-only cookies, MongoDB session revocation, rate limiting, and Origin/CSRF checks.
- Added frontend authentication context and pages (`client/src/Auth.jsx`, `client/src/AuthPage.jsx`, `client/src/useAuth.js`) wrapping protected workspace routes in `client/src/App.jsx`.
- Added backend and frontend test coverage (`server/tests/auth.test.js`, `server/tests/env.test.js`, `client/src/Auth.test.jsx`) and updated `server/tests/health.test.js`.

## 2026-12-19 | Milestone 3 | Service management

Added service registration, owner-specific lists and details, manual status updates and confirmed deletion. The React pages use the existing authenticated shell, cookie session and CSRF header. Search, filters, sorting and page selection are stored in the URL. Editing sends only changed fields.

Express routes use the existing authentication middleware. Zod rejects unexpected keys and restricts status changes to PATCH. Every database lookup uses the authenticated owner. MongoDB enforces case-insensitive name uniqueness per owner and environment. Summary cards count all of the owner's services by status, while pagination counts matching records. Endpoint URLs are stored without making network requests.

### Verification

- Server npm test passed 25 tests in four suites. Nine new service tests used isolated MongoDB 8.0.12 and two registered accounts. They covered valid and invalid inputs, uniqueness on create and edit, owner isolation, CRUD, filters, substring search, sorting, pagination, invalid and missing IDs, missing sessions and CSRF rejection.
- Client npm test passed nine tests across two suites on two consecutive runs. Four new tests covered the empty state, validation, duplicate errors, creation, details, keyboard menu interaction, manual edits, deletion, queries and retry. A session expiry test initially sent focus before the service view finished loading. It now waits for the rendered empty state before dispatching focus.
- Client npm run build passed with 2,322 modules transformed. The JavaScript bundle was 359.86 kB (117.91 kB gzip).
- A separate integration run used the client Axios instance through a temporary Vite proxy, Express and isolated MongoDB. It registered an account, created and retrieved a service, changed Unknown to Maintenance, verified filtered counts, deleted the record and verified the total returned to zero.

### Limits

UI tests used jsdom and mocked responses. The proxy check supplied the session cookie from Node. Service status is manual. No endpoint monitoring, log ingestion, alert rules or incident workflows were added.

### Browser verification follow-up

An incognito browser session against isolated MongoDB verified creation with Unknown status, listing, edits to description and status, details, description search, environment and status filters, invalid URL rejection, duplicate rejection and confirmed deletion. The list returned to zero services. Inspected the desktop list at 1280 px, tablet navigation at 768 px, mobile list and deletion at 390 px, details at 375 px and the edit dialog at 320 px. These were simulated browser widths. Two-account API tests verified ownership isolation. The rerun passed 25 backend tests, nine frontend tests and the production build.

## 2026-12-19 | Milestone 4 | Service keys, log ingestion and Log Explorer

Implemented owner-only key changes on the service document, a dedicated ingestion route with header authentication and rate limits, structured metadata redaction, owner-scoped queries and a responsive explorer with event details. Added a development-only HTTP demo script and a reusable Postman collection with empty credentials. See the [ingestion guide](docs/log-ingestion.md) for contracts and limits.

### Verification

- Server npm test passed 35 tests in five suites with isolated MongoDB. Coverage includes key confidentiality, rotation and revocation, invalid input, request size, throttling, ownership, literal search, date and severity filters, paging, cleanup and the actual demo script.
- Client npm test passed 12 tests in three suites. The production build transformed 2,325 modules. The JS bundle was 371.66 kB (120.87 kB gzip).
- Signed into an isolated browser session, created Payment API in Development and generated its key on Service Details. Ran the Postman collection locally with Newman because the desktop automation helper was unavailable. Port 5096 was used for Express and 5196 for Vite to avoid the occupied defaults.
- The timeout event returned 201 and both collection assertions passed. An additional 28 demo events produced pages of 25 and four. ERROR returned eight events. Searching connection timeout returned one. The event detail showed payment-controller, statusCode 504, responseTime 3500 and endpoint /api/payments/process. Inspected the explorer and event dialog at mobile width as well.
- Rotated and revoked the keys through the browser. Replaying each invalidated key through Newman returned 401. A direct MongoDB count confirmed exactly one matching payment error before teardown. The temporary database and test servers were stopped. Nothing was seeded into the developer database.

## 2026-12-19 | Milestone 5 | Configurable automated alerts

Added owner-scoped rule management and Alert Center. Each persisted event synchronously evaluates enabled rules matching the service and severity against server ingestion time. A partial unique index enforces one active or acknowledged alert per rule. Trigger settings are snapshotted. Failed evaluation preserves ingestion and records a diagnostic. See [architecture and recovery](docs/alerts.md).

- Server npm test passed 45 tests across six suites on isolated MongoDB 8.0.12. The new suite covered CRUD, bounds, ownership, rolling windows, severity, disabled rules, duplicate prevention, independent rules and services, history, lifecycle transitions and recovery. Sixteen concurrent submissions yielded one open alert with 16 matches.
- Client npm test passed 15 tests across four suites. Production build passed in 7.12 seconds with 2,328 modules and a 384.88 kB JavaScript bundle (123.92 kB gzip).
- Browser verification used a separate temporary database, Express on 5096 and Vite on 5196. Signed in, selected Payment API, generated a key, created Payment API Failure, edited its description and disabled then enabled it. Four real ERROR submissions produced no alert. The fifth created one CRITICAL alert. Two more updated it to seven. After acknowledgement it reached eight without losing its status. After resolution, the ninth produced a separate active alert. MongoDB confirmed one resolved record at eight and one active record at nine before teardown.
- Inspected the Alert Center and rule editor at 390 x 844 in addition to the desktop workflow. Stopped the temporary servers and database. No application data was cleared. No incident automation was added.

## 2026-12-19 | Milestone 6 | Incident response and activity timeline

Added automatic correlation by owner, service and rule, independent manual incidents, ordered activity history, authorized log evidence and server-derived timing metrics. The [incident guide](docs/incidents.md) explains lifecycle policy, deletion behavior and recovery on standalone MongoDB.

- A regression run exposed an inherited unique activity index on the embedded pending array. The incident schema now clones the activity schema without that index. The dedicated activity collection retains sequence uniqueness.
- Server npm test passed 53 tests across seven suites. Incident coverage includes concurrent ingestion, repeated association, unique manual references, related and unrelated rules, lifecycle validation, authorization, exact metric calculations, history after deletion, pending associations and timeline recovery.
- Client npm test passed 17 tests across five suites. The Vite production build passed in 7.38 seconds with 2,331 modules and a 400.45 kB JavaScript bundle (127.03 kB gzip).
- In an isolated MongoDB 8.0.12 environment, registered Payment API with the Production label, generated a temporary key and configured Payment API Failure for five ERROR events within ten minutes at CRITICAL severity. Newman ran the Postman collection five times against Express on port 5096. All requests returned 201 and all ten assertions passed.
- The browser showed one critical alert and automatic incident INC-0001. Acknowledged, started investigation, added a gateway note, resolved with a summary and verified Alert Center showed one resolved alert and zero active alerts. Inspected the linked 504 timeout evidence and the mobile layout at 390 x 844. The UI showed six seconds to acknowledgement and 16 seconds to resolution.
- Created manual incident INC-0002 separately. MongoDB contained five logs, one alert, two incidents and seven activities at teardown. Revoked the test key and stopped the temporary servers and database. No development or production records were cleared.


## Milestone 7 — Analytics Dashboard

- Added backend analytics module (`validators/dashboard.js`, `services/dashboard.js`, `controllers/dashboard.js`, `routes/dashboard.js`) under `/api/dashboard/*` using owner-scoped MongoDB aggregation pipelines and zero-filled UTC time-series buckets (`24h`, `7d`, `30d`, `custom` up to 90 days).
- Added sparse `resolvedAt` index on `Incident` and timestamp index on `IncidentActivity`.
- Replaced static Overview in `client/src/App.jsx` with `client/src/dashboard/Dashboard.jsx` featuring KPI cards, MTTA/MTTR indicators, Recharts incident trends, alert severity donut, log volume/error area chart, service health table (explicitly labeled as manual status), recent incident activity, recent critical alerts, quick actions, `AbortController` cancellation, loading skeletons, empty state, and error retry.
- Added development-only `server/scripts/demo-seed.js` (`npm run demo:seed`) scoped to a dedicated demo user.
- Verified 58/58 backend tests (`tests/dashboard.test.js` + all existing suites), 21/21 frontend tests (`src/dashboard/Dashboard.test.jsx` + all existing suites), and Vite production build (`client/dist`).

## Milestone 8 — QA, Security Hardening & E2E Verification

- Audited backend routes, middleware, services, validators, models, and frontend components.
- Added HTTP security headers in `server/src/app.js` and fast-fail `503` DB unavailability guards in `server/src/routes/index.js` and `server/src/routes/ingest.js`.
- Fixed `ObjectId` map key normalization in `server/src/services/dashboard.js` (`toCountMap`).
- Added `server/tests/e2e-security.test.js` covering security headers, DB unavailability `503` responses, and the full 17-step end-to-end workflow.
- Verified `npm audit --omit=dev` (0 vulnerabilities in `server` and `client`), 61/61 backend tests (9/9 suites), 21/21 frontend tests (6/6 files), Vite production build, and secret-free `git status` (`server/.env` ignored).
