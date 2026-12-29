ALTER TABLE daily_lists
    ADD COLUMN weekdays int[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}',
    ADD COLUMN at_time time NOT NULL DEFAULT '00:00',
    ADD COLUMN starts date,
    ADD COLUMN ends date,
    ADD COLUMN rollover boolean NOT NULL DEFAULT false,
    ADD CHECK (starts <= ends);
ALTER TABLE todos ADD COLUMN routine_title text;
CREATE INDEX routine_open ON todos(account_id,routine_title)
    WHERE NOT completed AND deleted_at IS NULL AND routine_title IS NOT NULL;
