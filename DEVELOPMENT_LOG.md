# OpsPulse development log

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
