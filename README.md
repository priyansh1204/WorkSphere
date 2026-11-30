> Current checkpoint: [completion notes](docs/COMPLETION.md), [architecture](docs/ARCHITECTURE.md), [incident runbook](docs/INCIDENTS.md), [integrations](docs/INTEGRATIONS.md).

> Upgrade checkpoint: see [upgrade notes](docs/UPGRADE.md) for current changes, verification and remaining requirements.

# WorkSphere — local assessment application

Prerequisite: Docker Desktop with Linux containers and Compose. Open PowerShell in this folder.

```powershell
Copy-Item .env.example .env
# Edit .env: replace JWT_SECRET with a random secret (32+ characters).
docker compose up --build -d
docker compose logs -f api frontend
```
Press Ctrl+C to stop following logs (containers keep running). Open http://localhost:3000. Sign in as owner@example.test with the DEMO_PASSWORD from .env (default LocalDemo123!). A second isolated tenant uses other@example.test and the same local demo password. Create a project, select it, add a task, change its status. Analytics refresh every five seconds. API health: http://localhost:4000/health.

```powershell
docker compose exec api npm test
docker compose exec analytics pytest -q
docker compose ps
docker compose down
```
Database initialization runs only on first startup. `docker compose down -v` destroys all local data; use only for an intentional reset. Demo accounts are local-only; remove seeding before deployment. Do not commit .env.

## Architecture
Browser -> Next.js -> Express -> PostgreSQL. Express sends tenant-filtered task data to FastAPI. Worker polls committed audit events and enqueues BullMQ jobs in Redis. Notification primary key prevents duplicate inserts. PostgreSQL row locks and task version checks prevent lost updates; update and audit insert share a transaction. SQL uses parameters and composite tenant foreign keys. Access tokens expire after 15 minutes; refresh tokens rotate and are stored hashed. Logout revokes the session and its access tokens. UI tokens are in memory. Data fetching uses polling and authenticated SSE.

## Historical MVP assessment status (superseded)
1. Partial: responsive dashboard, login, forms, role-aware controls; separate role layouts missing.
2. Partial: versioned project/task/comment/audit endpoints; invitations, teams, milestones, full CRUD and layered controllers missing.
3. Partial: initial SQL schema, constraints and indexes; remaining entities and migration evolution missing.
4. Partial: JWT, refresh rotation, tenant filtering and basic roles; platform admin, project-specific membership and immediate access-token revocation missing.
5. Partial: streaming CSV status count; advanced metrics and export/error handling missing.
6. Partial: FastAPI completion and approximate cycle time; workload, health and delivery metrics missing. Analytics capped at 10,000 tasks.
7. Partial: polling, BullMQ retry and idempotent notification inserts; push, reminders and failed-job recovery missing.
8. Not implemented: external integrations.
9. Partial: local Compose and Dockerfiles; production hardening missing.
10. Requires real Git commits, PRs and branch protection by learner.
11. Partial: CI workflow; deployment, security scans and rollback missing.
12. Partial: validation and Python tests; full API, DB, UI and E2E tests missing.
13. Partial: FastAPI generated OpenAPI; Express spec and Postman missing.
14. Not deployed: HTTPS, domain, monitoring, backup and restore missing.
15. Partial: architecture description and concurrency design; incident drills and diagrams missing.

No Docker runtime was available when this package was generated. JavaScript syntax and Python compilation were checked only; builds and tests must be run locally. Dependencies need installation from package registries. Do not claim unverified results. Confirm AI assistance is permitted by cohort policy.

## Manual verification
- Sign in to tenant A, create project/task, note IDs. Sign in to tenant B in a separate browser; verify A's records are absent.
- Submit two PATCH requests with the same task version and tenant A access token: one should succeed, the other should return 409. Inspect audit and notifications endpoints.
- Verify invalid status returns 400 and missing access token returns 401.
- Capture actual test output, screenshots and GitHub Actions results. Never fabricate evidence.

## Consolidated upgrade
Read [FINAL-START-HERE.md](FINAL-START-HERE.md) before building this revision. Run the preparation script to resolve the replacement S3 SDK and regenerate the backend lockfile. The new workflow and deployment configuration require live verification. Use `scripts/backup.ps1` for a database archive outside the repository; object storage requires a separate backup.
