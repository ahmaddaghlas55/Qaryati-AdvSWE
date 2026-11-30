-- Reproducible real-data seed for 12 localities in Nablus Governorate.
-- Source: Palestinian Central Bureau of Statistics, "Projected Mid-Year Population
-- for Nablus Governorate by Locality 2017-2026", publish date 30 May 2021.
-- English and Arabic official locality names and 2017 projected populations are
-- from the PCBS tables. Coordinates are intentionally omitted because this source
-- does not provide them.
-- Source URL: https://microdata.pcbs.gov.ps/statisticsIndicatorsTables.aspx?lang=en&table_id=698

BEGIN;

INSERT INTO governorates (slug, name_ar, name_en)
VALUES ('nablus-real', 'نابلس', 'Nablus')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO sources (
  title, author, publisher, url, publication_year, type, created_by, created_at, updated_at
)
SELECT
  'Projected Mid-Year Population for Nablus Governorate by Locality 2017-2026',
  'Palestinian Central Bureau of Statistics',
  'Palestinian Central Bureau of Statistics',
  'https://microdata.pcbs.gov.ps/statisticsIndicatorsTables.aspx?lang=en&table_id=698',
  2021,
  'census',
  u.id,
  now(),
  now()
FROM (SELECT id FROM app_users ORDER BY id LIMIT 1) u
WHERE NOT EXISTS (
  SELECT 1 FROM sources
  WHERE title = 'Projected Mid-Year Population for Nablus Governorate by Locality 2017-2026'
);

WITH real_data(slug, name_ar, name_en, population) AS (
  VALUES
    ('bazzariya', 'بَزُّارْيَة', 'Bazzariya', 2770),
    ('burqa-nablus', 'بُرْقَة', 'Burqa', 4116),
    ('yasid', 'ياصِيد', 'Yasid', 2483),
    ('beit-imrin', 'بِيت إِمرِين', 'Beit Imrin', 3294),
    ('nisf-jubeil', 'نِصْف جُبَيْل', 'Nisf Jubeil', 467),
    ('sebastiya', 'سَبَسْطِية', 'Sabastiya', 3177),
    ('talluza', 'طَلُّوزة', 'Talluza', 2771),
    ('deir-sharaf', 'دِير شَرَفْ', 'Deir Sharaf', 2923),
    ('beita', 'بِيتَا', 'Beita', 11581),
    ('salim', 'سالِم', 'Salim', 6212),
    ('jamain', 'جَمَّاعِين', 'Jamma''in', 7372),
    ('qabalan', 'قَبَلان', 'Qabalan', 8124)
),
seed_user AS (SELECT id FROM app_users ORDER BY id LIMIT 1),
source AS (
  SELECT id FROM sources
  WHERE title = 'Projected Mid-Year Population for Nablus Governorate by Locality 2017-2026'
  LIMIT 1
)
INSERT INTO villages (
  slug, governorate_id, status, created_by, source_id, created_at, updated_at
)
SELECT d.slug, g.id, 'verified', u.id, s.id, now(), now()
FROM real_data d
CROSS JOIN seed_user u
CROSS JOIN source s
JOIN governorates g ON g.slug = 'nablus-real'
WHERE NOT EXISTS (
  SELECT 1 FROM villages v
  WHERE v.slug = d.slug AND v.status = 'verified' AND v.deleted_at IS NULL
);

WITH real_data(slug, name_ar, name_en, population) AS (
  VALUES
    ('bazzariya', 'بَزُّارْيَة', 'Bazzariya', 2770),
    ('burqa-nablus', 'بُرْقَة', 'Burqa', 4116),
    ('yasid', 'ياصِيد', 'Yasid', 2483),
    ('beit-imrin', 'بِيت إِمرِين', 'Beit Imrin', 3294),
    ('nisf-jubeil', 'نِصْف جُبَيْل', 'Nisf Jubeil', 467),
    ('sebastiya', 'سَبَسْطِية', 'Sabastiya', 3177),
    ('talluza', 'طَلُّوزة', 'Talluza', 2771),
    ('deir-sharaf', 'دِير شَرَفْ', 'Deir Sharaf', 2923),
    ('beita', 'بِيتَا', 'Beita', 11581),
    ('salim', 'سالِم', 'Salim', 6212),
    ('jamain', 'جَمَّاعِين', 'Jamma''in', 7372),
    ('qabalan', 'قَبَلان', 'Qabalan', 8124)
),
seed_user AS (SELECT id FROM app_users ORDER BY id LIMIT 1),
source AS (
  SELECT id FROM sources
  WHERE title = 'Projected Mid-Year Population for Nablus Governorate by Locality 2017-2026'
  LIMIT 1
)
INSERT INTO village_names (
  village_id, value, value_normalized, language, type, is_current,
  status, source_id, created_by, created_at, updated_at
)
SELECT v.id,
       d.name_ar,
       d.name_ar,
       'ar',
       'official',
       TRUE,
       'verified',
       s.id,
       u.id,
       now(),
       now()
FROM real_data d
JOIN villages v ON v.slug = d.slug AND v.status = 'verified' AND v.deleted_at IS NULL
CROSS JOIN seed_user u
CROSS JOIN source s
WHERE NOT EXISTS (
  SELECT 1 FROM village_names vn
  WHERE vn.village_id = v.id AND vn.language = 'ar'
    AND vn.is_current AND vn.type = 'official'
    AND vn.status = 'verified' AND vn.deleted_at IS NULL
);

WITH real_data(slug, name_ar, name_en, population) AS (
  VALUES
    ('bazzariya', 'بَزُّارْيَة', 'Bazzariya', 2770),
    ('burqa-nablus', 'بُرْقَة', 'Burqa', 4116),
    ('yasid', 'ياصِيد', 'Yasid', 2483),
    ('beit-imrin', 'بِيت إِمرِين', 'Beit Imrin', 3294),
    ('nisf-jubeil', 'نِصْف جُبَيْل', 'Nisf Jubeil', 467),
    ('sebastiya', 'سَبَسْطِية', 'Sabastiya', 3177),
    ('talluza', 'طَلُّوزة', 'Talluza', 2771),
    ('deir-sharaf', 'دِير شَرَفْ', 'Deir Sharaf', 2923),
    ('beita', 'بِيتَا', 'Beita', 11581),
    ('salim', 'سالِم', 'Salim', 6212),
    ('jamain', 'جَمَّاعِين', 'Jamma''in', 7372),
    ('qabalan', 'قَبَلان', 'Qabalan', 8124)
),
seed_user AS (SELECT id FROM app_users ORDER BY id LIMIT 1),
source AS (
  SELECT id FROM sources
  WHERE title = 'Projected Mid-Year Population for Nablus Governorate by Locality 2017-2026'
  LIMIT 1
)
INSERT INTO village_names (
  village_id, value, value_normalized, language, type, is_current,
  status, source_id, created_by, created_at, updated_at
)
SELECT v.id, d.name_en, lower(d.name_en), 'en', 'official', TRUE,
       'verified', s.id, u.id, now(), now()
FROM real_data d
JOIN villages v ON v.slug = d.slug AND v.status = 'verified' AND v.deleted_at IS NULL
CROSS JOIN seed_user u
CROSS JOIN source s
WHERE NOT EXISTS (
  SELECT 1 FROM village_names vn
  WHERE vn.village_id = v.id AND vn.language = 'en'
    AND vn.is_current AND vn.type = 'official'
    AND vn.status = 'verified' AND vn.deleted_at IS NULL
);

WITH real_data(slug, name_ar, name_en, population) AS (
  VALUES
    ('bazzariya', 'بَزُّارْيَة', 'Bazzariya', 2770),
    ('burqa-nablus', 'بُرْقَة', 'Burqa', 4116),
    ('yasid', 'ياصِيد', 'Yasid', 2483),
    ('beit-imrin', 'بِيت إِمرِين', 'Beit Imrin', 3294),
    ('nisf-jubeil', 'نِصْف جُبَيْل', 'Nisf Jubeil', 467),
    ('sebastiya', 'سَبَسْطِية', 'Sabastiya', 3177),
    ('talluza', 'طَلُّوزة', 'Talluza', 2771),
    ('deir-sharaf', 'دِير شَرَفْ', 'Deir Sharaf', 2923),
    ('beita', 'بِيتَا', 'Beita', 11581),
    ('salim', 'سالِم', 'Salim', 6212),
    ('jamain', 'جَمَّاعِين', 'Jamma''in', 7372),
    ('qabalan', 'قَبَلان', 'Qabalan', 8124)
),
seed_user AS (SELECT id FROM app_users ORDER BY id LIMIT 1),
source AS (
  SELECT id FROM sources
  WHERE title = 'Projected Mid-Year Population for Nablus Governorate by Locality 2017-2026'
  LIMIT 1
)
INSERT INTO population_records (
  village_id, value, reference_date, date_precision, is_conflict,
  status, source_id, created_by, created_at, updated_at
)
SELECT v.id, d.population, DATE '2017-01-01', 'year', FALSE,
       'verified', s.id, u.id, now(), now()
FROM real_data d
JOIN villages v ON v.slug = d.slug AND v.status = 'verified' AND v.deleted_at IS NULL
CROSS JOIN seed_user u
CROSS JOIN source s
WHERE NOT EXISTS (
  SELECT 1 FROM population_records pr
  WHERE pr.village_id = v.id
    AND pr.reference_date = DATE '2017-01-01'
    AND pr.source_id = s.id
);

COMMIT;
