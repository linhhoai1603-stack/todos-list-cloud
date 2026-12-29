CREATE TABLE island_items (
    owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    item text NOT NULL,
    cost int NOT NULL CHECK(cost > 0),
    position int CHECK(position BETWEEN 0 AND 5),
    PRIMARY KEY(owner,item),
    UNIQUE(owner,position)
);
