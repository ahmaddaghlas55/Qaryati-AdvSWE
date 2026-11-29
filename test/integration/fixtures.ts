import { assertTestDatabase } from './database';

export async function seedPublicApiFixtures(): Promise<void> {
  await assertTestDatabase();
  const { prisma } = await import('../../src/shared/db/prisma');
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(940001)::text`;
    await tx.$executeRaw`
      INSERT INTO app_users (id, email, password_hash) OVERRIDING SYSTEM VALUE
      VALUES (900001, 'fixture@example.test', 'disabled-test-credential')
      ON CONFLICT (id) DO NOTHING
    `;
    await tx.$executeRaw`
      INSERT INTO governorates (id, slug, name_ar, name_en) OVERRIDING SYSTEM VALUE
      VALUES (900001, 'fixture-north', 'الشمال', 'Fixture North'),
             (900002, 'fixture-south', 'الجنوب', 'Fixture South'),
             (900003, 'fixture-empty', 'الوسط', 'Fixture Empty')
      ON CONFLICT (id) DO NOTHING
    `;
    await tx.$executeRaw`
      INSERT INTO sources (id, title, type, publication_year, author, publisher, url, created_by, updated_at)
      OVERRIDING SYSTEM VALUE
      VALUES
        (900001, 'Fixture Atlas', 'book', 1987, 'Fixture Author', 'Fixture Press',
          'https://example.test/atlas', 900001, '2020-01-01T00:00:00Z'),
        (900002, 'Fixture Atlas', 'map', 2004, NULL, NULL, NULL, 900001, '2020-01-01T00:00:00Z'),
        (900003, 'Fixture Gazette', 'book', 2004, NULL, NULL, NULL, 900001, '2020-01-01T00:00:00Z')
      ON CONFLICT (id) DO NOTHING
    `;
    await tx.$executeRaw`
      INSERT INTO villages
        (id, slug, governorate_id, status, source_id, created_by, updated_at,
         municipality, overview, elevation_m, area_km2)
      OVERRIDING SYSTEM VALUE
      SELECT 910000 + n, 'fixture-village-' || lpad(n::text, 4, '0'),
             CASE WHEN n <= 105 THEN 900001 ELSE 900002 END, 'verified', 900001, 900001,
             CASE WHEN n <= 2 THEN TIMESTAMPTZ '2021-01-01T00:00:00Z'
                  WHEN n = 3 THEN TIMESTAMPTZ '2019-01-01T00:00:00Z'
                  ELSE TIMESTAMPTZ '2020-01-01T00:00:00Z' END,
             CASE WHEN n = 1 THEN 'Fixture Municipality' END,
             CASE WHEN n = 1 THEN 'Synthetic village overview' END,
             CASE WHEN n = 1 THEN 123.45 END,
             CASE WHEN n = 1 THEN 6.789 END
      FROM generate_series(1, 1000) AS n
      ON CONFLICT (id) DO NOTHING
    `;
    await tx.$executeRaw`
      INSERT INTO villages (id, slug, governorate_id, status, created_by, deleted_at)
      OVERRIDING SYSTEM VALUE
      VALUES
        (920001, 'fixture-proposed', 900001, 'proposed', 900001, NULL),
        (920002, 'fixture-rejected', 900001, 'rejected', 900001, NULL),
        (920003, 'fixture-disputed', 900001, 'disputed', 900001, NULL),
        (920004, 'fixture-superseded', 900001, 'superseded', 900001, NULL),
        (920005, 'fixture-deleted', 900001, 'verified', 900001, '2022-01-01T00:00:00Z'),
        (920006, 'fixture-empty-proposed', 900003, 'proposed', 900001, NULL)
      ON CONFLICT (id) DO NOTHING
    `;
    await tx.$executeRaw`
      INSERT INTO village_names (id, village_id, value, language, type, is_current, status, source_id, created_by)
      OVERRIDING SYSTEM VALUE
      SELECT 930000 + n, 910000 + n, 'Fixture Village ' || lpad(n::text, 4, '0'),
             'en', 'official', TRUE, 'verified', 900001, 900001
      FROM generate_series(1, 1000) AS n
      WHERE n <> 4
      ON CONFLICT (id) DO NOTHING
    `;
    await tx.$executeRaw`
      INSERT INTO village_names
        (id, village_id, value, language, type, is_current, status, created_by, valid_from, valid_to, deleted_at)
      OVERRIDING SYSTEM VALUE
      VALUES
        (940001, 910001, 'قرية الاختبار', 'ar', 'official', TRUE, 'verified', 900001, '2021', NULL, NULL),
        (940002, 910001, 'Current Alternative', 'en', 'alternative', TRUE, 'verified', 900001, '2021', NULL, NULL),
        (940003, 910001, 'Older Verified', 'en', 'historical', FALSE, 'verified', 900001, '1990', NULL, NULL),
        (940004, 910001, 'Superseded Name', 'en', 'former', FALSE, 'superseded', 900001, '1980', '1990', NULL),
        (940005, 910001, 'Proposed Name', 'en', 'official', TRUE, 'proposed', 900001, '2022', NULL, NULL),
        (940006, 910001, 'Rejected Name', 'en', 'official', TRUE, 'rejected', 900001, '2022', NULL, NULL),
        (940007, 910001, 'Disputed Name', 'en', 'official', TRUE, 'disputed', 900001, '2022', NULL, NULL),
        (940008, 910001, 'Deleted Name', 'en', 'official', TRUE, 'verified', 900001, '2022', NULL, '2022-01-01T00:00:00Z'),
        (940009, 910001, 'Deleted Superseded', 'en', 'former', FALSE, 'superseded', 900001, '1985', NULL, '2022-01-01T00:00:00Z'),
        (940010, 920001, 'Name on Proposed Village', 'en', 'official', TRUE, 'verified', 900001, NULL, NULL, NULL),
        (940011, 920005, 'Name on Deleted Village', 'en', 'official', TRUE, 'verified', 900001, NULL, NULL, NULL)
      ON CONFLICT (id) DO NOTHING
    `;
  });
}
