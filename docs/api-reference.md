# OpsPulse API Reference

All browser endpoints under `/api/*` (except `/api/health`, `/api/auth/register`, and `/api/auth/login`) require an HTTP-only `opspulse` session cookie. Mutating requests (`POST`, `PATCH`, `DELETE`) require `Origin` matching `CLIENT_ORIGIN` and `X-OpsPulse: 1`.

## Health

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns API & MongoDB connection status (`200` or `503`) |

## Authentication

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public (CSRF + rate limit) | Register user (`201`) and set session cookie |
| `POST` | `/api/auth/login` | Public (CSRF + rate limit) | Authenticate user (`200`) and set session cookie |
| `GET` | `/api/auth/me` | Session | Return current user profile (`200` or `401`) |
| `POST` | `/api/auth/logout` | Session + CSRF | Revoke `Session` document and clear cookie (`204`) |

## Services & API Keys

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/services` | Session + CSRF | Register a service (`201`) |
| `GET` | `/api/services` | Session | List owned services with search, filters, pagination & summary |
| `GET` | `/api/services/:id` | Session | Get owned service details (`200` or `404`) |
| `PATCH` | `/api/services/:id` | Session + CSRF | Update service configuration or manual status (`200`) |
| `DELETE` | `/api/services/:id` | Session + CSRF | Delete service and cascade rules/logs (`204`) |
| `POST` | `/api/services/:id/api-key` | Session + CSRF | Generate initial API key (`201`, shown once) |
| `POST` | `/api/services/:id/api-key/rotate` | Session + CSRF | Atomically rotate API key (`200`, shown once) |
| `DELETE` | `/api/services/:id/api-key` | Session + CSRF | Revoke active API key (`200`) |

## Log Ingestion & Explorer

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/ingest/logs` | `X-API-Key` | Ingest log event, redact secrets, evaluate alert rules (`201`) |
| `GET` | `/api/logs` | Session | Query logs across owned services with severity counts & pagination |
| `GET` | `/api/logs/:id` | Session | Fetch full log details including redacted metadata (`200`) |

## Alert Rules & Alert Center

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/alert-rules` | Session + CSRF | Create alert rule (`201`) |
| `GET` | `/api/alert-rules` | Session | List owned alert rules |
| `GET` | `/api/alert-rules/:id` | Session | Get alert rule details |
| `PATCH` | `/api/alert-rules/:id` | Session + CSRF | Update rule (`409` if trigger fields change while alert open) |
| `DELETE` | `/api/alert-rules/:id` | Session + CSRF | Delete alert rule (`204`) |
| `GET` | `/api/alerts` | Session | List triggered alerts with summary counts |
| `GET` | `/api/alerts/:id` | Session | Get alert details |
| `PATCH` | `/api/alerts/:id/acknowledge` | Session + CSRF | Transition `ACTIVE` → `ACKNOWLEDGED` |
| `PATCH` | `/api/alerts/:id/resolve` | Session + CSRF | Transition `ACTIVE`/`ACKNOWLEDGED` → `RESOLVED` |

## Incidents & Activity Timeline

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/incidents` | Session + CSRF | Create manual incident (`201`) |
| `GET` | `/api/incidents` | Session | List incidents with status counts, search, filters & pagination |
| `GET` | `/api/incidents/:id` | Session | Get incident details, linked alerts, evidence logs & metrics |
| `PATCH` | `/api/incidents/:id` | Session + CSRF | Update title, description, or severity on unresolved incident |
| `PATCH` | `/api/incidents/:id/status` | Session + CSRF | Transition `OPEN` → `ACKNOWLEDGED` → `INVESTIGATING` → `RESOLVED` |
| `GET` | `/api/incidents/:id/timeline` | Session | Fetch append-only `IncidentActivity` timeline |
| `POST` | `/api/incidents/:id/comments` | Session + CSRF | Add investigation note while `INVESTIGATING` (`201`) |

## Analytics Dashboard

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard/overview` | Session | Current KPIs, range counts, MTTA & MTTR |
| `GET` | `/api/dashboard/incident-trends` | Session | Zero-filled created/resolved trends and breakdowns |
| `GET` | `/api/dashboard/service-health` | Session | Services with manual status, open counts & last log timestamp |
| `GET` | `/api/dashboard/alert-distribution` | Session | Severity/status distribution, top rules/services & critical alerts |
| `GET` | `/api/dashboard/log-distribution` | Session | Zero-filled log/error trends & severity counts |
| `GET` | `/api/dashboard/recent-activity` | Session | Latest 12 incident timeline events |
