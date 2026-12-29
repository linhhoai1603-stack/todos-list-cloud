CREATE TABLE daily_lists (
    account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    titles TEXT[] NOT NULL CHECK (cardinality(titles) BETWEEN 1 AND 50),
    next_day DATE NOT NULL
);
CREATE INDEX daily_lists_due ON daily_lists(next_day);
