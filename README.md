# OpsPulse — Incident Management and Service Monitoring Platform

![Node.js](https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-6.0%2B-47A248?logo=mongodb&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)

**OpsPulse** is a full-stack MERN incident management and service observability platform built for software engineering and DevOps teams. It unifies service registration, API-key-authenticated log ingestion, configurable threshold alerting, automated incident creation, developer investigation workflows, and MongoDB-aggregated operational analytics in a single console.

### Live Deployment
- **Frontend (Vercel):** [https://incident-management-platform-bay.vercel.app](https://incident-management-platform-bay.vercel.app)
- **Backend API (Render):** [https://opspulse-api-wzz1.onrender.com](https://opspulse-api-wzz1.onrender.com)
- **Health Check:** [https://opspulse-api-wzz1.onrender.com/api/health](https://opspulse-api-wzz1.onrender.com/api/health)
- **GitHub Repository:** [https://github.com/Yash555558/Incident-Management-Platform](https://github.com/Yash555558/Incident-Management-Platform)

---

## 1. Overview

Engineering teams operating multiple microservices and APIs need a structured way to ingest application error logs, detect recurring failures automatically, coordinate incident response, and measure recovery performance. OpsPulse provides an owner-scoped operations workspace from initial log ingestion through final incident resolution.

**Intended users:** Software developers, backend engineers, and DevOps/SRE responders managing application services.

---

## 2. Problem Statement

Without centralized incident tooling, engineering teams commonly face:

- **Scattered application logs:** Error events remain buried across local consoles or isolated log files with no unified search or severity filtering.
- **Manual failure detection:** Repeated errors go unnoticed until users report an outage.
- **Delayed, unstructured response:** Teams lack a clear lifecycle (`OPEN` → `ACKNOWLEDGED` → `INVESTIGATING` → `RESOLVED`) or audit trail of who acknowledged and fixed an issue.
- **Limited operational visibility:** Without tracked acknowledgement and resolution timestamps, teams cannot measure Mean Time to Acknowledge (MTTA) or Mean Time to Resolve (MTTR).

OpsPulse addresses these problems by connecting authenticated log ingestion directly to rolling-window alert rules, atomic incident correlation, an append-only activity timeline, and real-time MongoDB analytics.

---

## 3. Core Features

### Implemented Capabilities
- **Authentication & Session Management:** User registration and login with `bcrypt` password hashing (cost 12), HS256 JWTs stored in HTTP-only `SameSite=Lax` cookies, MongoDB-backed session revocation (`Session` TTL index), rate limiting, and Origin/header CSRF protection.
- **Service Registry:** Owner-scoped service CRUD (`name`, `category`, `environment`, `endpoint`, `tags`, manual operational `status`), search, filtering, sorting, and pagination.
- **Secure API Key Lifecycle:** Cryptographically random `ops_<43chars>` service keys stored only as SHA-256 digests (`keyHash`), with one-time plaintext reveal on generation, atomic rotation, and immediate revocation.
- **Log Ingestion & Log Explorer:** `POST /api/ingest/logs` authenticated via `X-API-Key`, automatic secret redaction in messages and metadata, 32 KB payload limit, per-service rate limiting, and a searchable/filterable Log Explorer UI.
- **Configurable Alert Rules & Evaluation Engine:** Rolling-window threshold rules (`threshold` matching logs within `windowMinutes`), synchronous evaluation on ingestion, partial unique index preventing duplicate open alerts per rule, and an Alert Center for acknowledging and resolving alerts.
- **Incident Management & Activity Timeline:** Automatic incident creation and alert correlation (grouped by owner, service, rule, and unresolved state), manual incident creation, strict lifecycle transitions (`OPEN` → `ACKNOWLEDGED` → `INVESTIGATING` → `RESOLVED`), investigation notes, required resolution summaries, and an append-only `IncidentActivity` timeline.
- **Database-Driven Analytics Dashboard:** Recharts visualizations and MongoDB aggregation pipelines for KPIs, incident trends, alert severity distribution, log volume/error trends, service health overview, MTTA/MTTR metrics, and `24h` / `7d` / `30d` / `custom` UTC date-range filtering.

### Planned Future Improvements (Not Yet Implemented)
- Automated HTTP uptime/latency probing (currently service status is manually assigned).
- Asynchronous message-queue ingestion (Redis/Kafka) and webhook/Slack/email notifications.

---

## 4. Technology Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Frontend | React 19, Vite 7, React Router 7 | Single-page operations console |
| Styling & Icons | Tailwind CSS v4, shadcn/ui (Radix UI), Lucide React, Sonner, cmdk | Dark-first zinc design system, accessible primitives, keyboard command palette, and toasts |
| UI Components | Magic UI-inspired Grid Pattern & Number Ticker (MIT) | Subtle auth grid background and reduced-motion-safe KPI counters |
| Data Visualization | Recharts 3 | Incident trends, alert donut, log volume charts |
| HTTP Client | Axios | API requests with `AbortController` & CSRF header |
| Backend | Node.js 22.13+, Express 5 | REST API, middleware, routing |
| Database | MongoDB 6.0+ / 8.0, Mongoose 9 | Persistence, indexes, aggregation pipelines |
| Auth & Security | `bcrypt`, `jsonwebtoken`, `express-rate-limit`, `zod` | Hashing, JWT sessions, throttling, strict input validation |
| Testing | Jest 30, Supertest, `mongodb-memory-server-core`, Vitest, Testing Library | Isolated integration & component tests |

---

## 5. Application Architecture

```mermaid
flowchart LR
  App["External Service"] -->|"POST /api/ingest/logs (X-API-Key)"| Ingest["Ingest Middleware & Rate Limiter"]
  Ingest --> LogSvc["Log Service + Redaction"]
  LogSvc -->|"Save Log"| Mongo[(MongoDB)]
  LogSvc --> AlertEval["Alert Evaluation Engine"]
  AlertEval -->|"Threshold Reached"| AlertModel["Alert Upsert"]
  AlertEval --> IncSync["Incident Correlation & Sync"]
  IncSync --> Mongo

  Browser["React 19 Console"] -->|"Axios (/api/* + Cookie + X-OpsPulse)"| Security["Security Headers, CORS & CSRF"]
  Security --> AuthMW["requireUser (JWT + Session)"]
  AuthMW --> Controllers["Controllers & Zod Validators"]
  Controllers --> Services["Domain & Analytics Services"]
  Services --> Mongo
```

Further details are in [docs/architecture.md](docs/architecture.md).

---

## 6. Application Workflow

```mermaid
sequenceDiagram
  actor Dev as Developer
  participant UI as OpsPulse UI
  participant API as Express API
  participant DB as MongoDB
  participant Ext as Payment API

  Dev->>UI: Register service & generate API key
  UI->>API: POST /api/services & /api/services/:id/api-key
  API->>DB: Store Service + SHA-256 keyHash
  Dev->>UI: Create alert rule (5 ERRORs in 10 min -> CRITICAL)
  Ext->>API: POST /api/ingest/logs (X-API-Key)
  API->>DB: Persist redacted Log
  API->>DB: Evaluate rolling window -> Upsert Alert
  API->>DB: Correlate/Create Incident + IncidentActivity
  Dev->>UI: Acknowledge -> Investigate -> Add note -> Resolve
  UI->>API: PATCH /api/incidents/:id/status & POST /comments
  API->>DB: Update Incident timestamps & append IncidentActivity
```

---

## 7. Database Design

```mermaid
erDiagram
  User ||--o{ Session : "has"
  User ||--o{ Service : "owns"
  User ||--o{ AlertRule : "owns"
  User ||--o{ Alert : "owns"
  User ||--o{ Incident : "owns"
  Service ||--o{ Log : "emits"
  Service ||--o{ AlertRule : "monitored by"
  AlertRule ||--o{ Alert : "triggers"
  Incident ||--o{ IncidentActivity : "records"
```

- **Strict Ownership:** Every `Service`, `AlertRule`, `Alert`, and `Incident` stores an immutable `owner` reference to `User`. `Log` queries scope through the user's owned `Service` IDs.
- **Key Indexes:**
  - `Service`: unique `{ owner, environment, name }`, unique sparse `{ keyHash }`.
  - `Log`: `{ service, timestamp: -1, _id: -1 }`, `{ service, severity, ingestedAt: -1, _id: -1 }`.
  - `Alert`: partial unique `{ rule }` for `ACTIVE`/`ACKNOWLEDGED` statuses.
  - `Incident`: partial unique `{ owner, service, rule }` for unresolved `AUTOMATIC` incidents; unique `{ 'links.alert' }`; sparse `{ owner, resolvedAt: -1 }`.
  - `IncidentActivity`: unique `{ incident, sequence }` and `{ incident, timestamp: -1, sequence: -1 }`.

---

## 8. Project Folder Structure

```text
Incident Management Platform/
├── client/
│   ├── src/
│   │   ├── alerts/          # Alert Rules & Alert Center UI + tests
│   │   ├── dashboard/       # Analytics Dashboard + Recharts + tests
│   │   ├── incidents/       # Incident list, detail, timeline + tests
│   │   ├── logs/            # Log Explorer & detail modal + tests
│   │   ├── services/        # Service registry & API key panel + tests
│   │   ├── App.jsx          # Protected shell & routing
│   │   ├── Auth.jsx         # Session context & auth routing
│   │   └── style.css        # Tailwind CSS v4 theme
│   ├── index.html
│   ├── package.json
│   ├── vercel.json          # Vercel SPA rewrite configuration
│   └── vite.config.js
├── docs/
│   ├── alerts.md
│   ├── api-reference.md
│   ├── architecture.md
│   ├── dashboard.md
│   ├── deployment.md
│   ├── development-log.md
│   ├── incidents.md
│   ├── log-ingestion.md
│   ├── OpsPulse.postman_collection.json
│   └── testing.md
├── server/
│   ├── scripts/
│   │   ├── demo-logs.js     # Sends sample logs to /api/ingest/logs
│   │   ├── demo-seed.js     # Seeds demo user data in development
│   │   └── reconcile-incidents.js
│   ├── src/
│   │   ├── config/          # Env validation, DB connection, service enums
│   │   ├── controllers/     # Express route handlers
│   │   ├── middleware/      # Auth, CSRF, API key, error normalization
│   │   ├── models/          # Mongoose schemas & indexes
│   │   ├── routes/          # Express routers
│   │   ├── services/        # Domain logic & MongoDB aggregations
│   │   ├── validators/      # Zod request schemas
│   │   ├── app.js           # Express app assembly
│   │   └── server.js        # HTTP server startup & graceful shutdown
│   ├── tests/               # Jest + Supertest integration suites
│   ├── .env.example
│   └── package.json
├── DEVELOPMENT_LOG.md
└── README.md
```

---

## 9. API Documentation

Full endpoint tables are in [docs/api-reference.md](docs/api-reference.md).

### Authenticated Log Ingestion Example

```bash
curl -X POST http://127.0.0.1:5000/api/ingest/logs \
  -H "Content-Type: application/json" \
  -H "X-API-Key: ops_replace_with_generated_service_key" \
  -d '{
    "severity": "ERROR",
    "message": "Payment gateway connection timeout",
    "source": "payment-worker",
    "requestId": "req-84920",
    "metadata": { "gateway": "stripe", "attempt": 3 }
  }'
```

**Response (`201 Created`):**

```json
{
  "receipt": {
    "id": "6764a1f9c8e4b20012345678",
    "ingestedAt": "2026-12-19T20:30:00.000Z"
  }
}
```

---

## 10. Installation and Local Setup

**Prerequisites:** Node.js `22.13+`, npm, and MongoDB `6.0+` (local or MongoDB Atlas).

```powershell
# 1. Clone the repository
git clone https://github.com/Yash555558/Incident-Management-Platform.git
cd "Incident-Management-Platform"

# 2. Install backend dependencies and configure server/.env
cd server
npm ci
Copy-Item .env.example .env
node -e "const fs=require('node:fs');fs.writeFileSync('.env',fs.readFileSync('.env','utf8').replace('JWT_SECRET=', 'JWT_SECRET='+require('node:crypto').randomBytes(48).toString('hex')))"

# 3. Start backend development server
npm run dev
```

In a second terminal:

```powershell
# 4. Install frontend dependencies and start Vite dev server
cd client
npm ci
npm run dev
```

### Running Tests and Production Build

```powershell
# Backend tests (Jest + Supertest + mongodb-memory-server-core)
cd server
npm test

# Frontend tests (Vitest + Testing Library) & production build
cd ../client
npm test
npm run build
```

---

## 11. Environment Variables

Defined in [server/.env.example](server/.env.example) and validated on startup by [server/src/config/env.js](server/src/config/env.js):

| Variable | Required | Purpose | Safe Example |
| --- | --- | --- | --- |
| `PORT` | No (default `5000`) | Express HTTP listening port | `5000` |
| `NODE_ENV` | No (default `development`) | Runtime mode (`development`, `test`, `production`) | `development` |
| `CLIENT_ORIGIN` | Yes | Exact allowed frontend origin for CORS & CSRF | `http://localhost:5173` |
| `JWT_SECRET` | Yes (`>= 32` chars) | Secret key for signing HS256 session JWTs | `<random-48-byte-hex>` |
| `MONGODB_URI` | Yes | MongoDB connection string | `mongodb://127.0.0.1:27017/opspulse` |

---

## 12. Demo Workflow

### One-Click Interactive Demo (Recommended)
Open the login page and click **Launch Interactive Demo** (`POST /api/auth/demo`). OpsPulse automatically creates an isolated temporary demo workspace (8-hour expiration) cloned from the seeded template, sets an HTTP-only session cookie, and redirects to the dashboard. Inside a demo workspace you can:
- Explore **8 services**, **360 logs**, **10 alert rules**, **18 alerts**, **12 incidents**, and **57 activity timeline events** across `24h`, `7d`, and `30d` windows.
- Click **Simulate Incident** on the dashboard to ingest 5 live `ERROR` logs through the real ingestion and alert evaluation pipeline.
- Click **Reset demo** in the header to restore your isolated demo workspace to its initial state.

### Public Demo Credentials
If signing in via the standard login form:
- **Email:** `demo@opspulse.com`
- **Password:** `OpsPulseDemo2026!`

The shared template account (`demo@opspulse.com`) is protected against destructive deletions (`DELETE /api/services/:id` and `DELETE /api/alert-rules/:id` return `403`).

### Seeding the Demo Template (`npm run seed:demo`)
```powershell
cd server
npm run seed:demo
```
The script is idempotent, requires a local `MONGODB_URI` (or explicit `OPSPULSE_ALLOW_DEMO_SEED=1` for Atlas/production), and never modifies non-demo users. Pass `--reset-demo` to recreate only the demo template dataset.

### Manual End-to-End Walkthrough
1. Register/sign in at `http://localhost:5173`.
2. Open **Services**, register `Payment API`, and generate an API key.
3. Open **Alert Rules** and create an enabled `CRITICAL` rule (`ERROR`, threshold `5` in `10` minutes).
4. Submit 5 `ERROR` logs via `docs/OpsPulse.postman_collection.json` or `OPSPULSE_DEMO_KEY=<key> npm run demo:logs -- 5`.
5. Confirm the `CRITICAL` alert in **Alert Center** and automatic incident `INC-0001` in **Incidents**.
6. Open `INC-0001`: **Acknowledge** → **Start investigation** → add an investigation note → **Resolve** with a resolution summary.
7. Return to **Overview** to inspect updated KPIs, charts, MTTA, MTTR, and recent activity.

---

## 13. Testing and Quality Assurance

- **Backend (`cd server && npm test`):** `9/9` suites passed, **`61/61` tests passed**, `0` failed, `0` skipped.
- **Frontend (`cd client && npm test`):** `6/6` files passed, **`21/21` tests passed**, `0` failed, `0` skipped.
- **Dependency Audit (`npm audit --omit=dev`):** `0` vulnerabilities in `server` and `client`.
- **Frontend Build (`cd client && npm run build`):** Succeeded (`2945` modules transformed).

See [docs/testing.md](docs/testing.md) for the full module breakdown and bug-fix log.

---

## 14. Security Implementation

- **Password & Key Hashing:** `bcrypt` (cost 12) for user passwords; SHA-256 digests (`keyHash`) for API keys (plaintext never persisted).
- **Sessions & CSRF:** HS256 JWTs in HTTP-only, `SameSite=Lax` cookies backed by MongoDB `Session` documents for instant logout revocation, plus `Origin === CLIENT_ORIGIN` and `X-OpsPulse: 1` checks on mutating browser requests.
- **Input & Query Hardening:** `z.strictObject` schemas reject unexpected fields, invalid ObjectIds, oversized payloads (`32kb` on ingestion, `1mb` on API), and prototype-pollution keys (`__proto__`, `constructor`, `$`).
- **Rate Limiting & Headers:** `express-rate-limit` on auth and ingestion routes; `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Cross-Origin-Resource-Policy` headers on all responses.
- **Log Redaction:** Sensitive keys and token patterns (`ops_*`, `Bearer`, `eyJ*`, `password=`) are redacted before persistence.

---

## 15. Screenshots and Demonstration

No screenshots are committed yet. Capture and place genuine screenshots from your running local or deployed instance before final submission:

- [ ] **Overview Dashboard:** KPI cards, MTTA/MTTR, Incident Trends, Alert Severity Donut, Service Health table.
- [ ] **Service Details & API Key Panel:** Registered `Payment API` with masked/generated key dialog.
- [ ] **Log Explorer:** Filtered `ERROR` logs and inspected log metadata modal.
- [ ] **Alert Rules & Alert Center:** Threshold rule editor and triggered `CRITICAL` alert.
- [ ] **Incident Detail & Activity Timeline:** `INC-0001` showing `SYSTEM` and `USER` timeline events and resolution summary.

---

## 16. AI-Assisted Development Experience

Primary implementation, debugging, and test verification were carried out using **T3 Code** (with Codex / Gemini models) as an engineering pair-programmer.

> **Action required before submission:** Add your 3–5 genuine **CodeZero** session activities below using only actual prompts, reviewed files, and outcomes from your CodeZero sessions (or attach CodeZero session screenshots):
>
> 1. **Activity 1 — Architecture Analysis:** *Pending your CodeZero session notes.*
> 2. **Activity 2 — Authentication & API Security Review:** *Pending your CodeZero session notes.*
> 3. **Activity 3 — Alert Engine & Duplicate Prevention Analysis:** *Pending your CodeZero session notes.*
> 4. **Activity 4 — Automated Testing & Edge-Case Review:** *Pending your CodeZero session notes.*
> 5. **Activity 5 — Code Quality & Refactoring:** *Pending your CodeZero session notes.*

---

## 17. Architectural Decisions and Trade-Offs

- **Modular Monolith vs. Microservices:** Express + MongoDB in a single deployable backend keeps deployment simple on Render while maintaining clean separation between routes, validators, services, and models.
- **Synchronous Evaluation vs. Message Queues (Redis/Kafka):** Evaluating alert rules and correlating incidents inline during `POST /api/ingest/logs` avoids extra queue infrastructure for an MVP, while `evaluationFailedAt` and `reconcile-incidents.js` protect against partial failures.
- **MongoDB Partial Unique Indexes:** Enforces one open alert per rule and one unresolved automatic incident per `(owner, service, rule)` directly in the database without distributed locks.

---

## 18. Known Limitations

- Service operational status is manually updated in Service Details; OpsPulse does not run automated HTTP uptime or latency probes.
- Dashboard time-series buckets are aligned to UTC and update on filter change or manual refresh rather than WebSockets.
- No ESLint script is configured in `package.json`.
- Incident reopening after `RESOLVED` is omitted in this MVP.

---

## 19. Future Improvements

- Background worker queue for high-throughput asynchronous log ingestion and rule evaluation.
- Outbound notification integrations (Slack, Discord, email, webhooks) on alert/incident creation.
- Scheduled synthetic endpoint health checks with latency tracking.
- Multi-user team/organization RBAC and real-time WebSocket dashboard updates.

---

## 20. Acknowledgments and Author

- **Author:** Yash Kumar
- **Repository:** [https://github.com/Yash555558/Incident-Management-Platform](https://github.com/Yash555558/Incident-Management-Platform)
- Built as part of the Software Developer Intern technical assessment for **Frigga Cloud Labs**.
