# Automated alerts

Use MongoDB 6.0 or newer with automatic index creation enabled or equivalent indexes provisioned before ingestion. The engine uses $firstN and a partial unique index with $in. The verification suite uses MongoDB 8.0.12.

## Try the Payment API rule

1. Sign in and register Payment API in Development. Generate an ingestion key in Service Details and store it securely.
2. Open Alert Rules and select New rule. Set the name to Payment API Failure, select Payment API, choose ERROR, threshold 5, window 10 minutes, CRITICAL and Enabled.
3. Use a fresh test service. In the server directory, set NODE_ENV to development and provide OPSPULSE_DEMO_KEY in the shell environment. Set PORT if the API uses a different port from 5000.
4. Run `npm run demo:logs -- 4` and refresh Alert Center. No alert should exist. Run `npm run demo:logs -- 1` within ten minutes. Refresh to see one critical alert. The numeric argument sends 1 to 50 ERROR events. Without an argument the script retains its original four-level demo.
5. Send two more errors. The same alert should show seven matching events. Acknowledge it, send another error and refresh. The acknowledged alert updates without reopening. Resolve it and send a ninth error while the previous events are still in the window. The new active alert should show nine matches. The resolved record stays at eight.
6. Revoke the test key and clear the environment variable. Demo logs pass through the normal endpoint and count toward enabled rules.

## REST API

All endpoints require the existing HTTP-only session cookie. Writes also require the configured Origin and X-OpsPulse header. Resource lookups include the authenticated owner. Missing and foreign IDs return 404, malformed IDs and invalid input return 400, and duplicate names or invalid transitions return 409.

| Method | Path | Success |
| --- | --- | --- |
| POST | /api/alert-rules | 201 with rule |
| GET | /api/alert-rules | 200 with rules, services and pagination |
| GET | /api/alert-rules/:id | 200 with rule |
| PATCH | /api/alert-rules/:id | 200 with updated rule |
| DELETE | /api/alert-rules/:id | 204, retains alert history |
| GET | /api/alerts | 200 with alerts, counts, services and pagination |
| GET | /api/alerts/:id | 200 with alert snapshot and evidence IDs |
| PATCH | /api/alerts/:id/acknowledge | 200 from ACTIVE |
| PATCH | /api/alerts/:id/resolve | 200 from ACTIVE or ACKNOWLEDGED |

Example rule body, replacing service with an owned service ID:

```json
{
  "name": "Payment API Failure",
  "description": "Payment gateway timeout threshold",
  "service": "0123456789abcdef01234567",
  "logSeverity": "ERROR",
  "threshold": 5,
  "windowMinutes": 10,
  "severity": "CRITICAL",
  "enabled": true
}
```

Names are trimmed, limited to 100 characters and unique per owner and service ignoring case. Description is optional up to 1,000 characters. Choose an exact log level (DEBUG, INFO, WARN, ERROR, FATAL), an integer threshold of 1 to 10,000, an integer window of 1 to 1,440 minutes and LOW, MEDIUM, HIGH or CRITICAL alert severity. Enabled defaults to true. PATCH accepts a nonempty subset of the fields, including enabled alone. Resolve any open alert before changing the service, log level, threshold or window. Other edits affect future snapshots only.

List queries accept service, severity, search (literal, up to 100 characters), page, limit (1 to 100, default 12) and order (asc or desc). Rules also accept logSeverity and enabled (true or false) and sort by update time. Alerts accept status and sort (lastDetectedAt, firstTriggeredAt or matchingCount). Default order is descending. Alert Center counts span the owner's workspace regardless of filters. Open critical counts ACTIVE and ACKNOWLEDGED critical alerts. Pagination totals reflect the current filters.

## Evaluation and storage

After each successful log write, the API synchronously evaluates enabled rules for that service and exact log severity. It checks the service owner, counts records in the inclusive rolling window ending at evaluation time using ingestedAt, and keeps the five most recent matching log IDs. The event timestamp submitted by the sender has no effect. Logs received before a rule was created, re-enabled or resolved can count while still in the window. Evaluation requires a new matching log. An old alert never resolves just because its window expires.

At or above threshold, an upsert records the service name and environment, rule title, description, severity, trigger settings and first trigger time on insertion. Subsequent writes refresh the last detection, count and evidence. A partial unique index on rule for ACTIVE and ACKNOWLEDGED enforces one open alert per rule. A competing insert retries as an update with a freshness check. Conditional state updates prevent resolving twice or acknowledging a resolved alert. Deleting a rule leaves its alerts available. Deleting a service removes its rules and logs but retains alert snapshots. Evidence IDs may no longer refer to live logs.

Indexes include the unique owner/service/name rule index, service/enabled/logSeverity and owner/updatedAt for rules, service/severity/ingestedAt/_id for logs, and owner-based alert indexes for last detection, status/severity and service/last detection.

## Failure recovery and limits

A 201 ingestion receipt confirms log persistence. Evaluation errors are reported to server stderr with the log ID and failed rule IDs when available. The API also attempts to mark the log with evaluationFailedAt, excluded from normal reads. If MongoDB is unavailable that marker can fail too. Investigate the server error, database availability and indexes. Operators can locate affected records using a read-only query:

```js
db.logs.find({ evaluationFailedAt: { $exists: true } }, { service: 1, severity: 1, ingestedAt: 1, evaluationFailedAt: 1 })
```

After correcting the issue, the next matching ingestion recomputes the current window using persisted logs. Inspect the original time range manually if the window has elapsed or no more matching logs arrive. Do not resend the same log as a retry because ingestion counts each submission. Markers record past failures and are not cleared automatically. There is no durable retry queue, historical replay or delivery guarantee.

Each matching rule adds synchronous query work. Ingestion, rule edits, deletion and resolution are separate database operations, so an evaluation already in flight can overlap an administrative change. The unique index still prevents two open records per rule. The UI uses manual refresh. New alerts enter the [incident workflow](incidents.md). External notifications are not included.
