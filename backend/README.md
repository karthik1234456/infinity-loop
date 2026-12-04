# ConsortiumIQ API

Privacy-preserving cross-organization statistical analytics REST API built with **Node.js, Express, better-sqlite3, JWT, and Zod**. Banks and hospitals run joint consortium analyses without ever sharing or exposing raw records (`bank_transactions` and `patient_encounters` remain strictly internal).

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Run server (auto-creates data/app.db and seeds demo data if empty)
npm start

# 3. Force fresh drop & reseed anytime
npm run seed

# 4. Run feature test suite
npm test
```

Server listens on `http://0.0.0.0:8000` (API base: `/api/v1`).

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8000` | HTTP server port |
| `HOST` | `0.0.0.0` | Bind address |
| `JWT_SECRET` | `consortiumiq-dev-secret-key` | JWT signing secret |
| `JWT_EXPIRES_IN` | `7d` | Bearer token TTL |
| `DB_PATH` | `data/app.db` | SQLite database file path |
| `MIN_GROUP_SIZE` | `10` | Small-cell suppression threshold |
| `MIN_PARTICIPATING_ORGS` | `2` | Minimum approved orgs required to run analysis |

## Deploying on Render

1. Create a new **Web Service** pointing to the repository (`rootDir: backend`).
2. **Build Command**: `npm install`
3. **Start Command**: `npm start`
4. Set environment variables (`NODE_VERSION=20`, `JWT_SECRET`, `MIN_GROUP_SIZE=10`, `MIN_PARTICIPATING_ORGS=2`). On first boot, `data/app.db` is auto-created and seeded.
