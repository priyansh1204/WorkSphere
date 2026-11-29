BEGIN;

ALTER TABLE tasks
ADD COLUMN start_date DATE;

ALTER TABLE tasks
ADD CONSTRAINT task_valid_dates
CHECK (
    start_date IS NULL
    OR due_date IS NULL
    OR due_date >= start_date
);

CREATE INDEX tasks_org_status_idx
ON tasks(org_id, status);

CREATE INDEX tasks_org_updated_idx
ON tasks(org_id, updated_at);

INSERT INTO schema_migrations(version)
VALUES ('002_task_management');

COMMIT;