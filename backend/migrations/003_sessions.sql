BEGIN;
ALTER TABLE refresh_tokens ADD COLUMN session_id UUID;
DELETE FROM refresh_tokens;
CREATE TABLE sessions(id UUID PRIMARY KEY,user_id INT NOT NULL,org_id INT NOT NULL,expires TIMESTAMPTZ NOT NULL,FOREIGN KEY(org_id,user_id) REFERENCES memberships(org_id,id));
ALTER TABLE refresh_tokens ALTER COLUMN session_id SET NOT NULL;
ALTER TABLE refresh_tokens ADD FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX refresh_session_idx ON refresh_tokens(session_id);
INSERT INTO schema_migrations(version) VALUES ('003_sessions');
COMMIT;
