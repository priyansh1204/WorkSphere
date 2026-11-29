BEGIN;
CREATE TABLE integration_outbox(id bigserial PRIMARY KEY, kind text NOT NULL, payload jsonb NOT NULL, delivered_at timestamptz, attempts int NOT NULL DEFAULT 0, next_attempt timestamptz NOT NULL DEFAULT now());
CREATE INDEX integration_pending ON integration_outbox(next_attempt) WHERE delivered_at IS NULL;
INSERT INTO schema_migrations(version) VALUES ('004_integrations');
COMMIT;
