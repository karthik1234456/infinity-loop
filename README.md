# ConsortiumIQ — Cross-Bank Anti-Fraud & Healthcare Benchmarking Consortium

## Instant Demo Workspace

- **Live App**: `https://consortiumiq.onrender.com` *(or Vercel frontend + Render API)*
- **Health Check**: `GET /api/v1/health`
- **No Login Step**: Visiting `/` or any route opens the app automatically authenticated in the background as the default Bank Admin demo role (`Meridian National Bank`), configured via environment variables (`VITE_DEMO_*`).
- **Role Switching**: Use the **"Switch role"** dropdown in the top header at any time to swap across **Bank Admin**, **Second Bank Admin**, **Hospital Admin**, **Auditor**, and **Consortium Admin** to test the multi-org **approval workflow**, **403** protections, and **audit log**.

---

## Problem Statement

Banks fighting payment fraud and hospitals benchmarking clinical quality face a critical data dilemma: fraud rings and clinical patterns span across institutions, yet **raw records never shared** regulations (banking secrecy, DPDP/GDPR, HIPAA) strictly forbid pooling raw `bank_transactions` or `patient_encounters` into a central database.

## Our Solution

**ConsortiumIQ** is a **privacy-preserving consortium** platform for **cross-bank anti-fraud** and **healthcare benchmarking**. Participating banks and hospitals run **joint analysis** through a mandatory **approval workflow** and **organization-level access** controls. Each organization's raw records stay inside its isolated store; the engine computes local aggregates, enforces a **minimum group size** (`MIN_GROUP_SIZE=10`), logs every action in an immutable **audit log**, and publishes **aggregated insights** only.

---

## Requirements to Features

| Requirement | Feature | UI Page | Backend Endpoint |
| --- | --- | --- | --- |
| **Authentication & Session** | Automatic background demo authentication via env variables + JWT Bearer auth (7d) | Header Role Indicator (`AppLayout`) | `POST /api/v1/auth/login`, `GET /me`, `POST /logout` |
| **RBAC** | Role-filtered navigation, **"Switch role"** dropdown, `requireRole` middleware | Sidebar & Header (`AppLayout`) | `requireAuth`, `requireRole(...)` |
| **Organization Management** | Own org full view + public directory, create/edit org, add users, suspend/activate | `/organizations` | `GET/POST /api/v1/organizations`, `PUT /:id`, `GET/POST /:id/users`, `PATCH /:id/status` |
| **Dataset Management** | Data Catalog ("Metadata only. Raw records are never shared."), column names only for partners | `/datasets` | `GET/POST /api/v1/datasets`, `GET/PUT/DELETE /:id`, `GET /:id/metadata` |
| **Collaborative Analysis** | Type-filtered orgs, dynamic metrics/`group_by`, Inference Risk Meter, live status stepper | `/analyses/new`, `/analyses`, `/analyses/:id` | `POST/GET /api/v1/analyses`, `GET /:id`, `GET /:id/status` |
| **Approval Workflow** | Pending approval inbox, Approve / Reject with reason, automatic execution upon quorum | `/approvals` | `GET /api/v1/approvals`, `POST /api/v1/analyses/:id/approve`, `/reject` |
| **Privacy Controls** | Local partial aggregation, `< 10` & single-org suppression, Privacy Guarantees panel | `/analyses/:id/results`, `/results` | `GET /api/v1/analyses/:id/results` (`AnalysisEngine`) |
| **Audit Logs** | Filterable & paginated audit trail (sessions, approvals, views, 403 denials with IP/UA) | `/audit-logs` | `GET /api/v1/audit-logs` |
| **APIs & Insights** | Cross-bank fraud breakdowns, hospital vs consortium benchmarks, demo reset | `/dashboard`, `/insights` | `GET /api/v1/insights/summary`, `/fraud`, `/healthcare`, `POST /admin/reset-demo` |
| **Seed Data** | Auto-seeds on boot if empty (4 orgs, 10 users, 2,200 internal rows, 4 analyses) | Auto-boot + Reset button | `src/db/seed.js`, `npm run seed` |
| **Tests** | Supertest API integration suite | Automated CI / CLI | `backend/tests/api.test.js` |

---

## Innovation Features

1. **Privacy Proof (`/privacy-proof`)**: A **"Live security test"** panel with a **"Try to access raw records"** button that calls blocked raw-record endpoints (`404`) and a cross-organization dataset (`403`), displaying the live HTTP responses alongside the newly recorded `access_denied` audit-log entry.
2. **Inference Risk Meter (`/analyses/new`)**: Real-time privacy advisor on the analysis creation form warning when only 2 organizations participate (*"with 2 parties each can infer the other's value, 3+ recommended"*) and scoring risk **Low / Medium / High** by participant count and minimum group size.
3. **"Why suppressed?" Tooltip (`/analyses/:id/results`)**: Every suppressed cell explains the exact privacy rule that hid it (combined sample size below `MIN_GROUP_SIZE`, or single-organization contribution).
4. **Consortium Insights Cards (`/dashboard`, `/insights`)**: Plain-English findings dynamically generated from live aggregated results only (e.g., cross-channel fraud ratios and hospital-vs-consortium readmission deltas).

---

## Privacy Design

- **Zero Raw Egress**: `bank_transactions` and `patient_encounters` are strictly internal tables; no endpoint, serializer, or response ever returns raw rows or internal credential hashes.
- **Two-Stage Aggregation**: `AnalysisEngine` computes local `GROUP BY` partial counts/sums per approved organization in SQL, then combines only aggregate partials across the consortium.
- **Suppression Rules**: Any group with `sample_size < min_group_size` (default `10`) or `participating_orgs < 2` is stored and returned with `suppressed: true` and `value: null`.
- **Consent & Auditability**: Only `approved` organizations are queried; every 403 denial, session event, approval, rejection, run, and result view is written to `audit_logs` with IP and User-Agent.

---

## Architecture

```mermaid
flowchart LR
  UI["React + Vite SPA (frontend/dist)"] -->|Bearer JWT /api/v1| API["Express REST API (backend/src)"]
  API --> Auth["JWT Auth + RBAC + Org Scope"]
  Auth --> Workflow["Approval Workflow"]
  Workflow --> Engine["AnalysisEngine (Local Partials -> Consortium Combine)"]
  Engine --> Privacy["Suppression (< MIN_GROUP_SIZE or < 2 Orgs)"]
  API --> DB[("SQLite data/app.db (MySQL-portable)")]
  API --> Audit["AuditLogger (403, sessions, runs, views)"]
```

---

## Tech Stack

- **Backend**: Node.js 22, Express, `better-sqlite3` (parameterized SQL, MySQL-portable schema), `jsonwebtoken`, `bcryptjs`, `zod`, `helmet`, `cors`, `morgan`
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS (dark/light mode), React Router, Recharts, Lucide React
- **Testing**: Vitest + Supertest (API), Playwright (full browser E2E + accessibility checks)

---

## API Overview

All routes are prefixed with `/api/v1` and return the standard envelope `{"success": bool, "message": string, "data": any, "meta": {}}` (plus `"errors"` on `4xx`). See full request/response examples in [backend/docs/API.md](backend/docs/API.md).

---

## How to Run Locally

```bash
# Install backend and frontend dependencies, then start both concurrently
npm run install:all && npm run dev
```

Open [http://localhost:5173](http://localhost:5173) (Vite dev server proxies `/api` to `http://localhost:8000`).

To start only the backend API + built frontend together on `:8000`:

```bash
npm start
```

To force a fresh database reseed:

```bash
npm run seed
```

> **Cold-Start & Keep-Alive Note**: On free hosting tiers (such as Render Free), the server may sleep after inactivity. The frontend API client automatically retries 3 times (30s timeout with backoff) and shows `"Waking up the secure consortium server..."`. For always-warm demos, configure **UptimeRobot** to ping `GET /api/v1/health` every 5 minutes.

---

## How to Run Tests

```bash
# 1. Backend API integration & privacy tests (Vitest + Supertest)
npm --prefix backend test

# 2. Frontend typecheck, lint & production build
npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build
```

---

## Screenshots

| Live Dashboard & Insights (`/`) | New Analysis & Inference Risk Meter (`/analyses/new`) |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![New Analysis](docs/screenshots/new-analysis.png) |

| Privacy Guarantees & Suppression (`/analyses/:id/results`) | Live Privacy Proof (`/privacy-proof`) |
| --- | --- |
| ![Results](docs/screenshots/results.png) | ![Privacy Proof](docs/screenshots/privacy-proof.png) |

---

## Limitations and Future Scope

- *Node/Express + SQLite for zero-setup deployment, schema portable to MySQL; production needs 3+ participating organizations* (`MIN_PARTICIPATING_ORGS=3`) so participants cannot deduce peer values by subtraction.
- **Future Scope**: Swap SQLite for MySQL/PostgreSQL, integrate differential privacy noise / secure multi-party computation (MPC), and connect live bank core-ledger and hospital HL7/FHIR ingestion adapters.

---

## Team

- **Karthik** ([@karthik1234456](https://github.com/karthik1234456)) — Architecture, Backend Engine, Frontend Integration & Testing
