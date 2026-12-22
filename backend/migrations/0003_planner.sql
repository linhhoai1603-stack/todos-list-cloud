ALTER TABLE accounts
  ADD COLUMN google_sub TEXT UNIQUE,
  ADD COLUMN email TEXT UNIQUE,
  ADD COLUMN telegram_id BIGINT UNIQUE,
  ADD COLUMN link_code TEXT UNIQUE,
  ADD COLUMN link_until TIMESTAMPTZ;

CREATE TABLE mail_tokens (
  account_id UUID REFERENCES accounts ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify','reset')),
  address TEXT NOT NULL,
  token_hash BYTEA NOT NULL UNIQUE,
  expires TIMESTAMPTZ NOT NULL DEFAULT now() + interval '20 minutes',
  PRIMARY KEY (account_id,purpose)
);
CREATE TABLE workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(64) NOT NULL
);
CREATE TABLE members (
  workspace UUID REFERENCES workspaces ON DELETE CASCADE,
  account UUID REFERENCES accounts ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin','manager','member')),
  PRIMARY KEY (workspace, account)
);
CREATE INDEX member_lookup ON members(account);
ALTER TABLE todos
  ADD COLUMN workspace UUID REFERENCES workspaces ON DELETE CASCADE,
  ADD COLUMN assignee UUID REFERENCES accounts ON DELETE SET NULL,
  ADD COLUMN status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','done')),
  ADD COLUMN priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  ADD COLUMN due_at TIMESTAMPTZ,
  ADD COLUMN category VARCHAR(48) NOT NULL DEFAULT '',
  ADD COLUMN tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none','daily','weekly','monthly')),
  ADD COLUMN remind_minutes INT,
  ADD COLUMN notified_at TIMESTAMPTZ,
  ADD COLUMN retry_after TIMESTAMPTZ,
  ADD COLUMN next_created BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE todos DROP CONSTRAINT new_todos_require_owner;
UPDATE todos SET status='done' WHERE completed;
ALTER TABLE todos ADD CONSTRAINT new_todos_require_owner CHECK (account_id IS NOT NULL) NOT VALID;
ALTER TABLE todos ADD CONSTRAINT consistent_status CHECK (completed = (status='done'));
CREATE INDEX workspace_tasks ON todos(workspace,created_at DESC);
CREATE INDEX upcoming_reminders ON todos(due_at) WHERE NOT completed AND notified_at IS NULL AND remind_minutes IS NOT NULL;
CREATE TABLE activity (
  id BIGSERIAL PRIMARY KEY,
  actor UUID REFERENCES accounts ON DELETE CASCADE NOT NULL,
  workspace UUID REFERENCES workspaces ON DELETE CASCADE,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);
CREATE INDEX activity_scope ON activity(workspace, id DESC);
