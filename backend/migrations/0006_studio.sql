ALTER TABLE accounts ADD COLUMN home text[] NOT NULL DEFAULT '{}';
ALTER TABLE workspaces ADD COLUMN companion varchar(20) NOT NULL DEFAULT 'Mây';
CREATE TABLE focus_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    room uuid REFERENCES workspaces ON DELETE SET NULL,
    task uuid REFERENCES todos ON DELETE SET NULL,
    minutes integer NOT NULL CHECK(minutes IN (15,25,45,60)),
    ends_at timestamptz,
    paused_ms integer CHECK (paused_ms BETWEEN 1 AND 3600000),
    finished_at timestamptz,
    CHECK ((ends_at IS NULL) = (paused_ms IS NOT NULL))
);
CREATE UNIQUE INDEX focus_active ON focus_sessions(owner) WHERE finished_at IS NULL;
CREATE INDEX focus_completed ON focus_sessions(owner,finished_at);
CREATE INDEX focus_room ON focus_sessions(room) WHERE room IS NOT NULL;

CREATE TABLE habits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    title varchar(64) NOT NULL,
    archived boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX habit_owner ON habits(owner);
CREATE TABLE habit_checks (
    habit uuid NOT NULL REFERENCES habits ON DELETE CASCADE,
    day date NOT NULL,
    PRIMARY KEY(habit,day)
);
CREATE TABLE friendships (
    sender uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    recipient uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    accepted boolean NOT NULL DEFAULT false,
    CHECK (sender <> recipient),
    PRIMARY KEY(sender,recipient)
);
CREATE UNIQUE INDEX friend_pair ON friendships(least(sender,recipient),greatest(sender,recipient));
CREATE INDEX friends_inbox ON friendships(recipient);
CREATE TABLE watering (
    sender uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    recipient uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
    PRIMARY KEY(sender,recipient,day)
);
CREATE INDEX water_received ON watering(recipient);
CREATE TABLE offline_receipts (
    owner uuid REFERENCES accounts ON DELETE CASCADE,
    receipt uuid NOT NULL,
    PRIMARY KEY(owner,receipt)
);
CREATE TABLE web_push (
    endpoint text PRIMARY KEY CHECK(char_length(endpoint) <= 1500),
    owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX web_push_owner ON web_push(owner);
CREATE TABLE push_sent (
    endpoint text REFERENCES web_push ON DELETE CASCADE,
    task uuid REFERENCES todos ON DELETE CASCADE,
    due_at timestamptz NOT NULL,
    PRIMARY KEY(endpoint,task,due_at)
);
