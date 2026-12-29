ALTER TABLE accounts
  ADD COLUMN pet_name varchar(20) NOT NULL DEFAULT 'Bơ' CHECK (char_length(btrim(pet_name)) > 0),
  ADD COLUMN pet_kind text NOT NULL DEFAULT 'cat' CHECK (pet_kind IN ('cat', 'bunny', 'pup')),
  ADD COLUMN pet_item text NOT NULL DEFAULT 'leaf';

-- Retain earned progress after trash cleanup. Never store task text in the garden.
CREATE TABLE garden_blooms (
  task uuid PRIMARY KEY,
  recipient uuid REFERENCES accounts(id) ON DELETE SET NULL,
  earned_at timestamptz DEFAULT now()
);
CREATE INDEX garden_owner ON garden_blooms(recipient, earned_at);

-- A legacy completion date or team actor cannot be inferred from created_at.
-- Reserve these task IDs without inventing a completion today or a team reward.
INSERT INTO garden_blooms(task, recipient, earned_at)
SELECT id, CASE WHEN workspace IS NULL THEN account_id END, NULL
FROM todos WHERE completed;
