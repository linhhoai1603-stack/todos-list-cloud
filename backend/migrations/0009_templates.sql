CREATE TABLE task_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    name varchar(48) NOT NULL,
    titles text[] NOT NULL CHECK (cardinality(titles) BETWEEN 1 AND 50),
    UNIQUE(owner,name)
);
