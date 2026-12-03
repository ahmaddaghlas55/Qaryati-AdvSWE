-- Keep locale-aware folding on writes so broad searches do not repeat it on every row.
ALTER TABLE village_names
    ADD COLUMN search_value TEXT GENERATED ALWAYS AS (lower(value)) STORED,
    ADD COLUMN search_value_normalized TEXT GENERATED ALWAYS AS (lower(value_normalized)) STORED;
