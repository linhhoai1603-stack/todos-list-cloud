CREATE TABLE accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(32) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
    token_hash BYTEA PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX sessions_expiry ON sessions (expires_at);

CREATE TABLE login_limits (
    username VARCHAR(32) PRIMARY KEY,
    attempts INT NOT NULL,
    reset_at TIMESTAMPTZ NOT NULL
);

-- A legacy shared item has no trusted owner. Keep it inaccessible until assigned.
ALTER TABLE todos ADD COLUMN account_id UUID REFERENCES accounts(id) ON DELETE CASCADE;
ALTER TABLE todos ADD CONSTRAINT new_todos_require_owner CHECK (account_id IS NOT NULL) NOT VALID;
CREATE INDEX todos_account_order ON todos (account_id, created_at DESC, id DESC);
