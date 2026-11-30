BEGIN;
ALTER TABLE users ADD COLUMN platform_admin boolean NOT NULL DEFAULT false;
CREATE TABLE workflow_rules(org_id int PRIMARY KEY REFERENCES organizations(id), overdue_reminders boolean NOT NULL DEFAULT true);
CREATE TABLE task_reminders(org_id int NOT NULL,task_id int NOT NULL,reminder_date date NOT NULL,event_id bigint REFERENCES audit(id),PRIMARY KEY(org_id,task_id,reminder_date),FOREIGN KEY(org_id,task_id) REFERENCES tasks(org_id,id) ON DELETE CASCADE);
INSERT INTO schema_migrations(version) VALUES ('005_automation');
COMMIT;
