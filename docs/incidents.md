# Incident management

Open Incidents to review automatic detections or create a manual incident against an owned service. Select an incident reference to see its response controls, alert evidence and timeline. The list uses workspace-wide counts. Critical includes all unresolved critical incidents. Filtered pagination totals describe the current result set.

## Correlation and history

Every newly inserted alert from the threshold engine is marked for association. Repeated detections on the same alert update its matching count without creating another incident or another timeline entry. The correlation key is owner, service and alert rule. A new alert for that combination joins the existing unresolved automatic incident. Different rules stay separate even on the same service. Manual incidents have no rule and never absorb generated alerts. A resolved incident remains closed. A later new alert starts a new incident.

Alert Center can acknowledge or resolve an alert independently. This never automatically acknowledges or closes the developer's investigation. Incident acknowledgement and investigation leave alert state alone. Resolving the incident closes linked ACTIVE and ACKNOWLEDGED alerts with the incident resolution timestamp. Already resolved alerts keep their original resolution time. Alert changes never rewrite the incident title or severity.

The incident retains service name, environment and alert snapshots. Removing a service removes its keys, rules and logs while preserving alerts, incidents and timeline entries. Unavailable alerts fall back to their association-time snapshots. Missing evidence is not reconstructed. Live evidence is limited to the associated alert's latest referenced logs for the incident's owned service. Additional log metadata is retrieved only through the authenticated log detail endpoint. Incident and activity deletion are not exposed. Pre-milestone alerts without an association marker are not automatically backfilled.

## Lifecycle and API

All routes require a valid session. Writes require the configured Origin and X-OpsPulse header. IDs in paths are MongoDB resource IDs. Human references such as INC-0001 are searchable. Foreign and missing resources return 404. Invalid input returns 400, unavailable transitions or version conflicts 409.

| Method | Route | Result |
| --- | --- | --- |
| POST | /api/incidents | 201, manual incident with service, title, optional description and severity |
| GET | /api/incidents | 200, incidents, counts, available services and pagination |
| GET | /api/incidents/:id | 200, incident, linked alerts, evidence and metrics |
| PATCH | /api/incidents/:id | 200, edit title, description or severity while unresolved |
| PATCH | /api/incidents/:id/status | 200, advance one step using status |
| GET | /api/incidents/:id/timeline | 200, activities in ascending sequence |
| POST | /api/incidents/:id/comments | 201, add a comment while investigating |

List options include service, severity, source (AUTOMATIC or MANUAL), status, literal search by reference or title, sort (createdAt, updatedAt or reference), order (asc or desc), page and limit (1 to 100, default 12). The default is newest creation first.

1. OPEN records creation and the originating actor.
2. ACKNOWLEDGED records acknowledgedAt once.
3. INVESTIGATING records investigationStartedAt and enables comments of 1 to 2,000 characters.
4. RESOLVED requires resolutionSummary with at least two words and 12 to 2,000 characters. The API records resolvedAt and rejects further changes.

Example resolution body:

```json
{
  "status": "RESOLVED",
  "resolutionSummary": "Restored upstream connectivity and verified checkout."
}
```

Time to acknowledge and time to resolve are the differences from createdAt to the corresponding server timestamp in milliseconds. Missing milestones yield null. Age is elapsed time from creation to the current server time, frozen at resolution. The browser advances open ages between loads. Refresh to retrieve another developer's changes.

## Consistency and recovery

The design supports standalone MongoDB. A counter uses atomic increment for globally unique, increasing references. Concurrent insert retries can leave gaps. A partial unique index on owner, service and rule limits unresolved automatic incidents to one per group. A unique multikey index prevents an alert from linking across incidents. Link checks and optimistic version checks protect concurrent updates to the same incident. Owner/status/severity, owner/createdAt and owner/service/updatedAt indexes support listing. Activities have unique incident and sequence pairs.

Each incident write atomically stores pending events on the same document. The synchronization service persists each activity using its stable ID, performs any required alert resolution and clears the pending event only after success. Timeline entries are append-only through the API. The developer's identity comes from the authenticated session. Reads of the detail or timeline retry pending effects. A 503 synchronization error can mean the state was already saved. Refresh before resubmitting, especially for creation and notes.

The ingestion receipt remains 201 for a saved log. A warning and server diagnostics report incomplete evaluation or association. Do not resend the log. New alerts retain incidentPending until linking and timeline synchronization succeed. A later threshold hit retries pending associations for that rule. To recover after an outage, check the target database configuration and run the following in server:

```sh
npm run reconcile:incidents
```

This command processes marked alerts in trigger order and retries pending incident effects. It can be run again after correcting a failure. It does not reconstruct alerts that failed to be generated. See [alert recovery](alerts.md) for that case. Synchronization is not a distributed transaction. Readers may briefly observe intermediate state. There is no background worker, automatic reopening or notification delivery. The timeline and linked alerts are returned together per incident without separate pagination. Very long investigations may require paging or archival later.
