# Final review and submission

This patch hides archived projects and their tasks from default lists and analytics, preserves historical records, rejects new tasks in archived projects, and excludes archived projects from overdue reminders. Projects has an Include archived projects toggle. API clients can request historical lists with include_archived=true. Direct historical task access remains available to authorized tenant users. Smoke tests archive their generated projects. No database deletion or schema migration is needed.

Run scripts/finalize.ps1 from PowerShell. It rebuilds changed services, checks readiness, tests and audits, runs the smoke test and restores a PostgreSQL backup into a temporary separate database, then removes only that temporary database. Run on the local demo environment, not production. The restore check verifies project/task counts, not object storage or every table. Do not publish database dumps.

## Submission checklist
- Source: GitHub main and merged pull requests; grant evaluator access if private.
- Evidence: existing evidence directory plus actual final verification output.
- Demo: sign in, dashboard, projects/milestones, tasks/comments/attachments, teams, workflow, analytics, notifications, audit, tenant isolation and concurrent edits. Show Docker and CI. Explain limitations.
- Deployment: compose.production.yaml and Caddyfile are configuration only. Real cloud host, domain, TLS, production credentials, monitoring, SMTP, object backup and restore still require verification. Temporary tunnels are not production deployment; obtain evaluator approval for an alternative.
- Remaining coverage: comprehensive browser/component tests, duplicate job replay, external webhook verification, incident drills, complete API schemas and production deployment/rollback pipeline. Do not claim these are complete merely because smoke tests pass.
