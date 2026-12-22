ALTER TABLE todos
  ADD COLUMN description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 12000),
  ADD COLUMN checklist jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(checklist) = 'array' AND jsonb_array_length(checklist) <= 60),
  ADD COLUMN deleted_at timestamptz;
CREATE INDEX trash_expiry ON todos(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE TABLE comments (
  id bigserial PRIMARY KEY,
  task uuid NOT NULL REFERENCES todos ON DELETE CASCADE,
  author uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comment_thread ON comments(task, id);
CREATE TABLE notifications (
  id bigserial PRIMARY KEY,
  recipient uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  task uuid NOT NULL REFERENCES todos ON DELETE CASCADE,
  actor uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  reason text NOT NULL,
  seen boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inbox ON notifications(recipient, id DESC);
ALTER TABLE accounts
  ADD COLUMN totp_secret bytea,
  ADD COLUMN totp_pending bytea,
  ADD COLUMN totp_until timestamptz,
  ADD COLUMN totp_last bigint,
  ADD COLUMN recovery_hash bytea;

-- Only account IDs travel over NOTIFY. The client always reloads through authenticated APIs.
CREATE FUNCTION signal_daylist_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'members' THEN
    PERFORM pg_notify('daylist', OLD.account::text);
    DELETE FROM notifications WHERE recipient=OLD.account
      AND task IN (SELECT id FROM todos WHERE workspace=OLD.workspace);
  ELSIF NEW.workspace IS NULL THEN
    PERFORM pg_notify('daylist', NEW.actor::text);
  ELSE
    PERFORM pg_notify('daylist', account::text) FROM members WHERE workspace=NEW.workspace;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER changed AFTER INSERT ON activity FOR EACH ROW EXECUTE FUNCTION signal_daylist_change();
CREATE TRIGGER left_team AFTER DELETE ON members FOR EACH ROW EXECUTE FUNCTION signal_daylist_change();
