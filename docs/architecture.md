# OpsPulse Architecture

OpsPulse is a modular monolithic MERN application structured around clear boundaries between HTTP transport, input validation, domain services, and MongoDB persistence.

## Layer Responsibilities

- **React Client (`client/src`):** React 19 + React Router 7 + Tailwind CSS v4 + Recharts. Communicates with `/api/*` via Axios with `withCredentials: true` and `X-OpsPulse: 1` CSRF header.
- **Express App (`server/src/app.js`):** Sets security headers, configures CORS for `CLIENT_ORIGIN`, mounts `/api/ingest/logs` (API-key authenticated) separately from cookie/CSRF-protected `/api/*` routes, and normalizes errors via `middleware/errors.js`.
- **Middleware (`server/src/middleware/`):**
  - `auth.js`: `requireUser` (verifies HS256 JWT + active `Session` record in MongoDB) and `checkOrigin` (enforces `Origin === CLIENT_ORIGIN` and `X-OpsPulse: 1` on mutating requests).
  - `apiKey.js`: `requireApiKey` (validates `ops_<43chars>` format and SHA-256 `keyHash` lookup on `Service`).
  - `errors.js`: Centralized handling for `ZodError` (`400`), duplicate key `11000` (`409`), `incidentStatus` domain errors, payload/JSON errors, and sanitized `500` responses.
- **Validators (`server/src/validators/`):** Strict Zod schemas (`z.strictObject`) rejecting unknown fields, invalid ObjectIds, oversized metadata, and invalid date ranges.
- **Services (`server/src/services/`):** Domain logic for authentication, service CRUD, SHA-256 API key lifecycle, log ingestion & redaction, synchronous alert rule evaluation (`alertEvaluation.js`), incident correlation & timeline sync (`incidentSync.js`), and MongoDB aggregation analytics (`dashboard.js`).
- **Models (`server/src/models/`):** Mongoose schemas for `User`, `Session`, `Service`, `Log`, `AlertRule`, `Alert`, `Incident`, `IncidentCounter`, and `IncidentActivity`.

## Key Design Decisions

- **Synchronous Alert & Incident Evaluation:** Evaluating rules inline during `POST /api/ingest/logs` avoids Redis/Kafka operational overhead for an MVP while preserving log persistence on evaluation failure (`evaluationFailedAt` marker + `reconcile:incidents` recovery).
- **Database-Backed Duplicate Prevention:** Partial unique indexes on `Alert` (one open alert per rule) and `Incident` (one unresolved automatic incident per owner + service + rule) prevent race conditions under concurrent ingestion.
- **Append-Only Activity Timeline:** `IncidentActivity` records are written with monotonic `sequence` numbers and never exposed to update or delete endpoints.
