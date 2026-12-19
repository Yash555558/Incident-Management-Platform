# OpsPulse Analytics Dashboard

The analytics dashboard aggregates real MongoDB records across services, logs, alert rules, alerts, incidents, and incident activity timelines. Every endpoint requires an authenticated session and scopes all queries to `req.user._id`.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/dashboard/overview` | Current-state KPIs, range-scoped counts, MTTA, and MTTR |
| GET | `/api/dashboard/incident-trends` | Zero-filled created vs resolved trends and distributions |
| GET | `/api/dashboard/service-health` | Services with manual status, open incidents/alerts, and last log time |
| GET | `/api/dashboard/alert-distribution` | Alert severity/status counts, top rules, top services, and recent critical alerts |
| GET | `/api/dashboard/log-distribution` | Zero-filled log/error trends, severity counts, and top affected services |
| GET | `/api/dashboard/recent-activity` | Latest 12 incident timeline events across owned incidents |

## Date-range filtering

All range-aware endpoints accept:

- `range=24h` (hourly UTC buckets for the last 24 hours)
- `range=7d` (daily UTC buckets for the last 7 days, default)
- `range=30d` (daily UTC buckets for the last 30 days)
- `range=custom&from=<ISO>&to=<ISO>` (hourly buckets if span `<= 48h`, daily otherwise; maximum 90 days)

Invalid dates, `from >= to`, or ranges exceeding 90 days return HTTP `400`.

## MTTA and MTTR formulas

Both metrics are calculated in MongoDB aggregation pipelines over the selected `[from, to]` window:

- **MTTA (Mean Time to Acknowledge):**
  Average of `(acknowledgedAt - createdAt)` for incidents created in `[from, to]` where `acknowledgedAt != null` and `acknowledgedAt >= createdAt`.
- **MTTR (Mean Time to Resolve):**
  Average of `(resolvedAt - createdAt)` for incidents with `status === 'RESOLVED'`, `resolvedAt` in `[from, to]`, and `resolvedAt >= createdAt`.

Each metric returns both the average in milliseconds (`null` if sample count is `0`) and the sample count. The UI renders `N/A` when no valid samples exist.

## Demo data seeding

A development-only seed script is available in `server`:

```powershell
cd server
npm run demo:seed
```

It requires `NODE_ENV=development` and a local `MONGODB_URI` (or `OPSPULSE_ALLOW_DEMO_SEED=1`). It seeds data only for a dedicated demo account (`demo@opspulse.local` by default) without clearing other users' records. Pass `--reset-demo` to recreate only that demo user's records.

## Known limitations

- Service operational status is manually assigned in Service Details; OpsPulse does not run automated HTTP uptime or latency probes.
- Time-series buckets are aligned to UTC.
- Dashboard updates on mount, filter change, and manual refresh rather than WebSocket streaming.
