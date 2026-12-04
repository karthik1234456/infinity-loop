# ConsortiumIQ REST API (`/api/v1`)

- **Auth**: `Authorization: Bearer <token>`
- **Success Envelope**: `{"success": true, "message": "...", "data": ..., "meta": {}}`
- **Error Envelope**: `{"success": false, "message": "...", "data": null, "meta": {}, "errors": {"field": ["msg"]}}`

---

## Health

- `GET /api/v1/health`
```json
{
  "success": true,
  "message": "ConsortiumIQ API is healthy.",
  "data": { "status": "ok", "timestamp": "2026-12-04T10:00:00.000Z", "min_group_size": 10, "min_participating_orgs": 2 },
  "meta": {}
}
```

## Session & Access Control

Use the auto-authenticated workspace or the **"Switch role"** dropdown in the header. Backend endpoints remain protected by JWT Bearer tokens, `requireAuth`, `requireRole(...)`, and organization-level access middleware (`401`/`403`).

- `POST /api/v1/auth/login` — Exchanges configured environment demo role settings for a scoped JWT (`200`)
- `GET /api/v1/auth/me` — Auth required -> `200` `{ user, organization }`
```json
{
  "success": true,
  "message": "Session verified.",
  "data": {
    "user": { "id": 3, "name": "Rohan Kulkarni", "organization_id": 1, "role": "org_admin", "is_active": true },
    "organization": { "id": 1, "name": "Meridian National Bank", "type": "bank", "city": "Mumbai", "status": "active" },
    "token": "<jwt>"
  },
  "meta": {}
}
```
- `POST /api/v1/auth/logout` — Auth required -> `200`

## Organizations

- `GET /api/v1/organizations` — Admin gets all; others get own org + public directory (`name`, `type`, `city`, `status`)
```json
{ "success": true, "message": "Organization directory retrieved.", "data": [{ "id": 1, "name": "Meridian National Bank", "type": "bank", "city": "Mumbai", "status": "active", "is_own": true }], "meta": { "total": 4 } }
```
- `POST /api/v1/organizations` (`consortium_admin`) — `{ name, type, registration_number, country, city, description }` -> `201`
- `GET /api/v1/organizations/:id` — Own org or `consortium_admin` -> `200`
- `PUT /api/v1/organizations/:id` (`consortium_admin` / own `org_admin`) -> `200`
- `GET /api/v1/organizations/:id/users` (`consortium_admin` / own `org_admin`) -> `200`
- `POST /api/v1/organizations/:id/users` (`consortium_admin` / own `org_admin`) — Assign existing `user_id` or create member (`role`: `org_admin | analyst | auditor`) -> `201`
- `PATCH /api/v1/organizations/:id/status` (`consortium_admin`) — `{ status: "active"|"suspended" }` -> `200`

## Datasets (No Raw Records Endpoint)

- `GET /api/v1/datasets` — Own org full metadata; other orgs catalog with column names only
```json
{ "success": true, "message": "Datasets catalog retrieved.", "data": [{ "id": 2, "organization_id": 2, "organization_name": "Coastal Trust Bank", "name": "Coastal Retail & UPI Ledger FY26", "domain": "fraud", "record_count": 600, "columns": ["customer_ref", "amount", "merchant_category"], "is_own": false }], "meta": { "total": 4 } }
```
- `POST /api/v1/datasets` (`consortium_admin` / `org_admin`) — Domain must match org type -> `201`
- `GET /api/v1/datasets/:id` — Own org or `consortium_admin` (cross-org -> `403`)
- `GET /api/v1/datasets/:id/metadata` — Schema metadata (`403` cross-org)
- `PUT /api/v1/datasets/:id`, `DELETE /api/v1/datasets/:id` (`consortium_admin` / own `org_admin`)

## Analyses & Approvals

- `POST /api/v1/analyses` (`consortium_admin` / `org_admin` / `analyst`) — `{ title, description, type, participant_org_ids[], parameters: { group_by, metric, date_from, date_to } }` -> `201`
- `GET /api/v1/analyses` — Analyses requested by or including caller's org
- `GET /api/v1/analyses/:id`, `GET /api/v1/analyses/:id/status` — Participants only (`403` otherwise)
- `GET /api/v1/approvals` — Pending approval requests for caller's org
- `POST /api/v1/analyses/:id/approve` (`org_admin` of participant) — Runs `AnalysisEngine` once all respond
- `POST /api/v1/analyses/:id/reject` (`org_admin` of participant) — `{ reason }`
- `GET /api/v1/analyses/:id/results` — Approved participants only (`403` otherwise)
```json
{
  "success": true,
  "message": "Aggregated consortium results retrieved.",
  "data": {
    "analysis": { "id": 1, "title": "Cross-Bank Merchant Fraud Benchmark (FY26)", "status": "completed" },
    "results": [
      { "metric_key": "fraud_rate", "group_label": "Electronics", "value": 3.75, "sample_size": 240, "participating_orgs": 2, "suppressed": false },
      { "metric_key": "fraud_rate", "group_label": "Crypto Exchange", "value": null, "sample_size": 6, "participating_orgs": 2, "suppressed": true }
    ],
    "privacy_summary": { "min_group_size": 10, "groups_total": 6, "groups_suppressed": 1, "participating_orgs_count": 2 }
  },
  "meta": {}
}
```

## Insights & Audit Logs

- `GET /api/v1/insights/summary` -> `{ completed_analyses, active_analyses, pending_approvals, active_organizations, datasets_count, suppressed_groups, avg_fraud_rate, avg_readmission_rate }`
- `GET /api/v1/insights/fraud` -> `{ analysis, series, by_category, by_channel, by_region }`
- `GET /api/v1/insights/healthcare` -> `{ analysis, series, my_org_vs_consortium, benchmarks }`
- `GET /api/v1/audit-logs` (`consortium_admin`, `org_admin`, `auditor`) — Filters: `action`, `user_id`, `date_from`, `date_to`, `page`, `per_page` -> paginated `meta`
- `POST /api/v1/admin/reset-demo` (`consortium_admin`) — Drops and reseeds demo consortium data -> `200`
