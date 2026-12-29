CREATE TABLE time_blocks (
    owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    task uuid NOT NULL REFERENCES todos ON DELETE CASCADE,
    slot timestamptz NOT NULL,
    PRIMARY KEY(owner,task),
    UNIQUE(owner,slot)
);
