BEGIN;
DO $$
BEGIN
  IF current_database() <> 'qaryati_test' OR current_user <> 'qaryati_test'
    OR current_schema() <> 'public' OR current_setting('port') <> '55434'
    OR (SELECT count(*) FROM villages) <> 1006
    OR NOT EXISTS (SELECT 1 FROM villages WHERE id = 910001 AND slug = 'fixture-village-0001')
  THEN RAISE EXCEPTION 'Expected a fresh benchmark database with public API fixtures';
  END IF;
END $$;

INSERT INTO governorates (id, slug, name_ar, name_en) OVERRIDING SYSTEM VALUE
SELECT 901000 + n, 'synthetic-gov-' || n, 'محافظة اصطناعية ' || n, 'Synthetic governorate ' || n
FROM generate_series(1, 4) AS n;

INSERT INTO villages (
  id, slug, governorate_id, status, source_id, created_by, updated_at, municipality, deleted_at
) OVERRIDING SYSTEM VALUE
SELECT 1000000 + n, 'synthetic-village-' || lpad(n::text, 5, '0'),
       CASE WHEN n % 20 < 8 THEN 900001 WHEN n % 20 < 15 THEN 900002
            ELSE 901001 + n % 4 END,
       CASE WHEN n > 15300 THEN 'proposed' ELSE 'verified' END,
       900001, 900001, TIMESTAMPTZ '2022-01-01' + (n % 60) * interval '1 day',
       'Municipality ' || n % 48, CASE WHEN n BETWEEN 15001 AND 15300 THEN TIMESTAMPTZ '2023-01-01' END
FROM generate_series(1, 15600) AS n;

INSERT INTO village_names (
  village_id, value, value_normalized, language, type, is_current, status, source_id, created_by
)
SELECT 1000000 + n, label || lpad(n::text, 5, '0'),
       lower(label || lpad(n::text, 5, '0')), lang, kind, current_name, state, 900001, 900001
FROM generate_series(1, 15600) AS n
CROSS JOIN (VALUES
  ('Synthetic Village ', 'en', 'official', true, 'verified'),
  ('قرية اصطناعية ', 'ar', 'official', true, 'verified'),
  ('Historic Quarter ', 'en', 'historical', false, 'superseded')
) AS names(label, lang, kind, current_name, state)
WHERE current_name OR n % 3 = 0;
COMMIT;
ANALYZE;
