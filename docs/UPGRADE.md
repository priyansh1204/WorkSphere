# Upgrade checkpoint (not final submission)

Changes: automatic versioned migrations on API startup, Redis persistence, action-specific new notifications, same-origin frontend proxy, overdue/workload/project analytics and assigned-member UI restriction. Existing database volumes are preserved. Historical notifications are unchanged.

Copy the updated files over the existing checkout, preserving .env and .git. Run docker compose up --build -d, then docker compose ps, docker compose logs api --tail=50, docker compose exec api npm test, docker compose exec analytics pytest -q. Open localhost:3000 and verify login and metrics. Test a fresh installation in a separate Compose project with a separate volume before submission.

Verified in preparation environment: Node syntax checks and three Python tests. Docker, frontend build and database integration not run here. Existing evidence describes earlier versions only.

Remaining: full role-specific frontend, complete organization and milestone lifecycle, session revocation and resource authorization, real-time push, external integrations, comprehensive automated integration and browser tests, Swagger/Postman, CI security checks, live HTTPS deployment, incident drills and demonstration recording. Cycle time currently uses last update time as a proxy for completion time. Analytics is capped at 10,000 tasks. Do not present this checkpoint as completed assessment.
