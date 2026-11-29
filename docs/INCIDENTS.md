# Incident drill runbook (local only; results not yet recorded)

Before drills, back up the database and use fictional data. Record actual timestamps, logs, impact, recovery and prevention in evidence; do not claim a drill passed until observed.

| Scenario | Local drill | Expected recovery / evidence |
|---|---|---|
| Database unavailable | docker compose stop db | Health fails; start db, verify health and task reads. This tests outage, not latency. |
| Redis outage | docker compose stop redis | Worker logs connection errors; start redis, verify pending notifications eventually appear. |
| Duplicate job | Re-enqueue an existing audit event using BullMQ in a test environment | Unique event ID prevents duplicate notification; count rows before and after. |
| Email outage | Stop mailpit, create test invitation, restart mailpit before retry limit | Outbox retries; verify delivery and attempt count without printing payload. |
| Stale task update | Run scripts/capstone.mjs | One 200 and one 409, version increments once, audit preserved. |
| Cross-tenant access | Run capstone script | Other tenant gets 404 for task read/update. |

For database latency, use a controlled test-only lock or network latency injection and measure request duration; do not run destructive tests on production. For exhausted outbox jobs, inspect attempts and delivery status, correct root cause and design an authorized replay procedure. Webhook receiver must verify HMAC and deduplicate idempotency keys.
