# Log ingestion and exploration

## Send the first event

1. Sign in, open Services and create or select a service. Use a Development service for testing.
2. Open its details and confirm Generate key. Copy the key into a secret manager before closing the dialog. If it is lost, rotate it. Each service has one active key.
3. Import the [Postman collection](OpsPulse.postman_collection.json) into a local workspace. Provide apiKey through a private environment variable and set baseUrl to the API origin (default http://localhost:5000). Keep the exported collection free of credentials.
4. Send the Payment gateway timeout request. HTTP 201 returns an id and ingestedAt. Open View logs on the service, select ERROR and search for connection timeout. Select the message to inspect the metadata.

The wire field is severity. The server derives the service from X-API-Key. Do not include a service ID or browser cookies. Use HTTPS outside loopback. A backend application with an API key supplied by its environment can also send the following request using Node.js.

```js
const response = await fetch('http://localhost:5000/api/ingest/logs', {
  method: 'POST',
  redirect: 'error',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': process.env.OPSPULSE_API_KEY,
  },
  body: JSON.stringify({
    severity: 'ERROR',
    message: 'Payment gateway connection timeout',
    source: 'payment-controller',
    requestId: 'pay-1042',
    timestamp: new Date().toISOString(),
    metadata: { statusCode: 504, responseTime: 3500, endpoint: '/api/payments/process' },
  }),
})
if (!response.ok) throw new Error('Ingestion failed with HTTP ' + response.status)
console.log(await response.json())
```

## API

All management and read routes use the normal session cookie. Key mutations also require the configured Origin and X-OpsPulse: 1. Only the ingestion POST uses API key authentication. Browser CORS settings deliberately do not enable cross-origin use of that header.

| Method | Path | Result |
| --- | --- | --- |
| POST | /api/services/:id/api-key | 201, key and state |
| POST | /api/services/:id/api-key/rotate | 200, replacement key and state |
| DELETE | /api/services/:id/api-key | 200, revoked state |
| POST | /api/ingest/logs | 201, event receipt |
| GET | /api/logs | 200, logs, owned service options, counts and pagination |
| GET | /api/logs/:id | 200, event with service and redacted metadata |
| GET | /api/services/:id/logs | 200, list scoped to the path service |

Management endpoints return 409 for conflicting key state. Invalid input returns 400, missing or invalid authentication 401, CSRF failures 403, unavailable or unowned resources 404, oversized requests 413, unsupported encoding or media type 415 and throttled requests 429.

### Ingestion contract

- One uncompressed JSON object per request, up to 32 KiB. Unknown fields are rejected.
- severity must be DEBUG, INFO, WARN, ERROR or FATAL. message must be nonblank and at most 4,096 characters.
- timestamp is optional ISO 8601 with a timezone, up to five minutes ahead of the server. Omission uses the current time. ingestedAt always comes from the server.
- Optional source and requestId each accept 1 to 128 characters. metadata must be a JSON object up to 8 KiB when reserialized. The depth limit is eight below the root. Dotted keys, dollar signs, null bytes and prototype-related names are rejected.
- The process limits ingestion to 600 requests per IP and 120 per service in each minute window. Failed validation counts toward these budgets. These counters reset on restart and are local to one API process. Configure trusted proxies for the deployment network.

### Query contract

Use service (ObjectId), severity, search (up to 100 characters), from and to (inclusive ISO timestamps), order (desc or asc), page (starts at 1) and limit (1 to 100, default 25). Search matches literal substrings in message, source and requestId, ignoring case. Service-specific routes use the service in the path. Results sort by event time with an ID tie-breaker. Counts cover the filtered result across pages. The explorer interprets selected days in the browser's local timezone. Search terms appear in URLs, so avoid searching for sensitive values.

### Security and operational boundaries

The server generates 32 random bytes with Node crypto and stores a unique SHA-256 digest on the service, excluded from ordinary queries. Generation and rotation reveal the raw value once in a no-store response. Rotation atomically replaces the digest. Revocation removes it. The service retains the latest creation and revocation times, including a revocation time on rotation. Requests already authenticated can finish. Never ship keys to frontend bundles or log request headers.

Metadata redaction walks arrays and objects, normalizes field names and masks common password, cookie, authorization, credential, API key and token fields. String processing masks recognizable OpsPulse keys, bearer/basic credentials, JWT-like values and some inline assignments. It cannot reliably identify arbitrary secrets, encoded values, personal data or every free-form message. It may also mask harmless values. Prefer a small allowlist of safe fields at the source. Do not send raw headers, full request bodies or credentials.

Service deletion removes the service and then its logs. Cleanup is not transactional with concurrent writes. Reads require a currently owned service. There is no automatic retention window, deduplication or full-text index. Literal searches and offset pagination are intended for modest volumes. Ingestion evaluates [automated alert rules](alerts.md). Service status remains manual. New alerts enter the [incident workflow](incidents.md).

## Development demo

From server, set NODE_ENV to development and inject OPSPULSE_DEMO_KEY into the shell environment from a secret manager. Set PORT if the API differs from 5000. Run `npm run demo:logs`. The script reads the shell environment only and targets 127.0.0.1. By default it sends four HTTP requests through the normal ingestion endpoint with INFO, WARN, ERROR and FATAL levels, a [DEMO] message prefix, source opspulse-demo and metadata.demo set to true. It refuses other environments. No demo HTTP route exists. The records remain until the test service is deleted. Remove the temporary environment variable and revoke its key after use.
