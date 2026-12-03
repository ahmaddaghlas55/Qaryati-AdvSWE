import { Prisma, type PrismaClient } from '@prisma/client';

import { ConflictError } from '../errors/app-error';

// A fact keeps its original foreign key and provenance across village publication.
// The live village and its non-deleted superseded predecessors form the read scope.
function villageLineage(villageId: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    WITH RECURSIVE village_lineage(id, supersedes_id, deleted_at, path) AS (
      SELECT id, supersedes_id, deleted_at, ARRAY[id] FROM villages WHERE id = ${villageId}
      UNION ALL
      SELECT ancestor.id, ancestor.supersedes_id, ancestor.deleted_at, lineage.path || ancestor.id
      FROM village_lineage lineage
      JOIN villages ancestor ON ancestor.id = lineage.supersedes_id
      WHERE ancestor.status = 'superseded'
        AND NOT ancestor.id = ANY(lineage.path)
    )
    SELECT id FROM village_lineage WHERE deleted_at IS NULL ORDER BY cardinality(path)
  `;
}

export async function villageFactIds(prisma: Pick<PrismaClient, '$queryRaw'>, villageId: bigint): Promise<bigint[]> {
  const rows = await prisma.$queryRaw<{ id: bigint }[]>(villageLineage(Prisma.sql`${villageId}`));
  return rows.map(({ id }) => id);
}

// List queries can skip recursion for rows that do not replace an earlier village.
export const villageFactIdsForRow = Prisma.sql`
  CASE WHEN v.supersedes_id IS NULL THEN ARRAY[v.id]
  ELSE ARRAY(${villageLineage(Prisma.sql`v.id`)}) END
`;

export const officialVillageNamesForRow = Prisma.sql`
  SELECT MAX(official_name.value) FILTER (WHERE official_name.language = 'ar') AS name_ar,
         MAX(official_name.value) FILTER (WHERE official_name.language = 'en') AS name_en
  FROM (
    SELECT DISTINCT ON (vn.language) vn.language, vn.value
    FROM village_names vn
    WHERE vn.village_id = ANY(${villageFactIdsForRow})
      AND vn.is_current AND vn.type = 'official' AND vn.status = 'verified' AND vn.deleted_at IS NULL
    ORDER BY vn.language, array_position(${villageFactIdsForRow}, vn.village_id), vn.id
  ) official_name
`;

export function publishedVillageSuccessor(villageId: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    WITH RECURSIVE village_versions(id) AS (
      SELECT id FROM villages WHERE id = ${villageId}
      UNION
      SELECT successor.id FROM villages successor
      JOIN village_versions version ON successor.supersedes_id = version.id
      WHERE successor.status IN ('verified', 'superseded')
    )
    SELECT v.id, v.slug FROM village_versions version
    JOIN villages v ON v.id = version.id
    WHERE v.status = 'verified' AND v.deleted_at IS NULL
    ORDER BY v.id DESC LIMIT 1
  `;
}

export async function assertVillageFactLineage(
  prisma: Pick<PrismaClient, '$queryRaw'>,
  villageId: string,
  predecessorVillageId: string,
): Promise<void> {
  if (villageId === predecessorVillageId) return;
  const current = BigInt(villageId);
  const previous = BigInt(predecessorVillageId);
  if ((await villageFactIds(prisma, current)).includes(previous)
      || (await villageFactIds(prisma, previous)).includes(current)) return;
  throw new ConflictError('A revision must belong to the same village lineage');
}
