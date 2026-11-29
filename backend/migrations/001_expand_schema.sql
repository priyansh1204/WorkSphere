
BEGIN;

-- Teams
CREATE TABLE teams (
    id SERIAL PRIMARY KEY,
    org_id INT NOT NULL REFERENCES organizations(id),
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (org_id, id),
    UNIQUE (org_id, name)
);

-- Team members
CREATE TABLE team_members (
    org_id INT NOT NULL,
    team_id INT NOT NULL,
    user_id INT NOT NULL,
    PRIMARY KEY (org_id, team_id, user_id),
    FOREIGN KEY (org_id, team_id)
        REFERENCES teams(org_id, id),
    FOREIGN KEY (org_id, user_id)
        REFERENCES memberships(org_id, id)
);

-- Organization invitations
CREATE TABLE invitations (
    id SERIAL PRIMARY KEY,
    org_id INT NOT NULL REFERENCES organizations(id),
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (
        role IN ('manager', 'member', 'auditor')
    ),
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'ACCEPTED', 'REVOKED')),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Project milestones
CREATE TABLE milestones (
    id SERIAL PRIMARY KEY,
    org_id INT NOT NULL,
    project_id INT NOT NULL,
    name TEXT NOT NULL,
    due_date DATE,
    status TEXT NOT NULL DEFAULT 'TODO'
        CHECK (status IN ('TODO', 'IN_PROGRESS', 'DONE')),
    UNIQUE (org_id, project_id, id),
    FOREIGN KEY (org_id, project_id)
        REFERENCES projects(org_id, id)
);

-- Expand project information
ALTER TABLE projects
    ADD COLUMN description TEXT,
    ADD COLUMN start_date DATE,
    ADD COLUMN due_date DATE,
    ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'COMPLETED', 'ARCHIVED')),
    ADD COLUMN created_at TIMESTAMPTZ DEFAULT NOW();

-- Expand task information
ALTER TABLE tasks
    ADD COLUMN description TEXT,
    ADD COLUMN priority TEXT NOT NULL DEFAULT 'MEDIUM'
        CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
    ADD COLUMN due_date DATE,
    ADD COLUMN assigned_to INT,
    ADD COLUMN milestone_id INT,
    ADD COLUMN parent_task_id INT,
    ADD CONSTRAINT tasks_org_project_id_unique
        UNIQUE (org_id, project_id, id),
    ADD CONSTRAINT task_assignee_fk
        FOREIGN KEY (org_id, assigned_to)
        REFERENCES memberships(org_id, id),
    ADD CONSTRAINT task_milestone_fk
        FOREIGN KEY (org_id, project_id, milestone_id)
        REFERENCES milestones(org_id, project_id, id),
    ADD CONSTRAINT task_parent_fk
        FOREIGN KEY (org_id, project_id, parent_task_id)
        REFERENCES tasks(org_id, project_id, id),
    ADD CONSTRAINT task_not_own_parent
        CHECK (parent_task_id IS NULL OR parent_task_id <> id);

-- Attachment metadata
CREATE TABLE attachments (
    id SERIAL PRIMARY KEY,
    org_id INT NOT NULL,
    task_id INT NOT NULL,
    uploaded_by INT NOT NULL,
    file_name TEXT NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    FOREIGN KEY (org_id, task_id)
        REFERENCES tasks(org_id, id),
    FOREIGN KEY (org_id, uploaded_by)
        REFERENCES memberships(org_id, id)
);

-- Performance indexes
CREATE INDEX tasks_assignee_idx
    ON tasks(org_id, assigned_to);

CREATE INDEX tasks_priority_idx
    ON tasks(org_id, priority);

CREATE INDEX tasks_due_date_idx
    ON tasks(org_id, due_date);

CREATE INDEX milestones_project_idx
    ON milestones(org_id, project_id);

CREATE INDEX invitations_email_idx
    ON invitations(org_id, email);

-- Migration history
CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO schema_migrations(version)
VALUES ('001_expand_schema');

COMMIT;
