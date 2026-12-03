import { Prisma, PrismaClient } from '@prisma/client';

import { officialVillageNamesForRow, publishedVillageSuccessor, villageFactIdsForRow } from '../../shared/db/village-lineage';

import {
  VillageDetail,
  VillagePageQuery,
  VillageRepository,
  VillageSummary,
} from './villages.repository';

interface VillageRow {
  slug: string;
  name_ar: string | null;
  name_en: string | null;
  governorate_slug: string;
  governorate_name_ar: string;
  governorate_name_en: string;
  municipality: string | null;
  overview?: string | null;
  elevation_m?: Prisma.Decimal | null;
  area_km2?: Prisma.Decimal | null;
  updated_at: Date;
}

interface CountRow {
  total_items: bigint;
}

type SearchPageRow = CountRow & (VillageRow | { slug: null });

interface LocationRow {
  latitude: Prisma.Decimal;
  longitude: Prisma.Decimal;
  description: string | null;
  origin: string;
}

interface GeographicRelationRow {
  place_name_ar: string;
  place_name_en: string;
  place_type: string;
  relation: string;
  related_village_slug: string | null;
}

export function buildVillageOrderBy(
  sort: 'slug' | 'updatedAt',
  order: 'asc' | 'desc',
): Prisma.Sql {
  if (sort === 'updatedAt') {
    return order === 'asc'
      ? Prisma.sql`v.updated_at ASC, v.slug ASC`
      : Prisma.sql`v.updated_at DESC, v.slug ASC`;
  }

  return order === 'asc'
    ? Prisma.sql`v.slug ASC`
    : Prisma.sql`v.slug DESC`;
}

export class PrismaVillageRepository implements VillageRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findPage(query: VillagePageQuery): Promise<{
    items: VillageSummary[];
    totalItems: number;
  }> {
    const governorateFilter = query.governorateSlug
      ? Prisma.sql`AND g.slug = ${query.governorateSlug}`
      : Prisma.empty;
    // PostgreSQL 17 implements UTF-8 ILIKE by folding both operands.
    // Stored name folds preserve those semantics while moving name folding to writes.
    const searchPattern = `%${query.search ?? ''}%`;
    const matchingName = Prisma.sql`
      vn_search.deleted_at IS NULL
      AND vn_search.status IN ('verified', 'superseded')
      AND (vn_search.search_value LIKE lower(${searchPattern}) OR vn_search.search_value_normalized LIKE lower(${searchPattern}))
    `;
    const searchFilter = query.search
      ? Prisma.sql`
          AND (
            lower(v.slug) LIKE lower(${searchPattern})
            OR lower(v.municipality) LIKE lower(${searchPattern})
            OR v.id IN (
              SELECT vn_search.village_id FROM village_names vn_search WHERE ${matchingName}
            )
            OR (v.supersedes_id IS NOT NULL AND EXISTS (
              SELECT 1 FROM village_names vn_search
              WHERE vn_search.village_id <> v.id
                AND vn_search.village_id = ANY(${villageFactIdsForRow})
                AND ${matchingName}
            ))
          )
        `
      : Prisma.empty;
    const orderBy = buildVillageOrderBy(query.sort, query.order);
    if (query.search) {
      return this.findSearchPage(query, Prisma.sql`${governorateFilter} ${searchFilter}`, orderBy);
    }

    const [countRows, pageRows] = await this.prisma.$transaction([
      this.prisma.$queryRaw<CountRow[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS total_items
        FROM villages v
        INNER JOIN governorates g ON g.id = v.governorate_id
        WHERE v.status = ${query.status}
          AND v.deleted_at IS NULL
          ${governorateFilter}
      `),
      this.prisma.$queryRaw<VillageRow[]>(Prisma.sql`
        WITH page AS MATERIALIZED (
          SELECT v.id, v.slug, v.municipality, v.updated_at, v.supersedes_id,
                 g.slug AS governorate_slug,
                 g.name_ar AS governorate_name_ar,
                 g.name_en AS governorate_name_en
          FROM villages v
          INNER JOIN governorates g ON g.id = v.governorate_id
          WHERE v.status = ${query.status}
            AND v.deleted_at IS NULL
            ${governorateFilter}
            ORDER BY ${orderBy}
          OFFSET ${query.skip}
          LIMIT ${query.take}
        )
        SELECT
          v.slug,
          names.name_ar,
          names.name_en,
          v.governorate_slug,
          v.governorate_name_ar,
          v.governorate_name_en,
          v.municipality,
          v.updated_at
        FROM page v
        LEFT JOIN LATERAL (${officialVillageNamesForRow}) names ON TRUE
        ORDER BY ${orderBy}
      `),
    ]);

    return {
      items: pageRows.map((row) => this.toSummary(row)),
      totalItems: Number(countRows[0]?.total_items ?? 0n),
    };
  }

  private async findSearchPage(
    query: VillagePageQuery,
    filters: Prisma.Sql,
    orderBy: Prisma.Sql,
  ): Promise<{ items: VillageSummary[]; totalItems: number }> {
    // The count and page share the expensive name match under one snapshot.
    // Start from the count so even an empty page returns the actual total.
    const rows = await this.prisma.$transaction(async (transaction) => {
      // EXPLAIN showed PostgreSQL spending seconds compiling the revised-name plan.
      // A transaction-local setting keeps this short request out of JIT without changing the pool.
      await transaction.$executeRaw`SET LOCAL jit = off`;
      return transaction.$queryRaw<SearchPageRow[]>(Prisma.sql`
        WITH matches AS MATERIALIZED (
          SELECT v.id, v.slug, v.municipality, v.updated_at, v.supersedes_id,
                 g.slug AS governorate_slug,
                 g.name_ar AS governorate_name_ar,
                 g.name_en AS governorate_name_en
          FROM villages v
          INNER JOIN governorates g ON g.id = v.governorate_id
          WHERE v.status = ${query.status} AND v.deleted_at IS NULL
            ${filters}
        ), page AS MATERIALIZED (
          SELECT v.* FROM matches v
          ORDER BY ${orderBy}
          OFFSET ${query.skip}
          LIMIT ${query.take}
        )
        SELECT v.*, names.name_ar, names.name_en, totals.total_items
        FROM (SELECT COUNT(*)::bigint AS total_items FROM matches) totals
        LEFT JOIN page v ON TRUE
        LEFT JOIN LATERAL (${officialVillageNamesForRow}) names ON TRUE
        ORDER BY ${orderBy}
      `);
    });

    return {
      items: rows.flatMap((row) => row.slug === null ? [] : [this.toSummary(row)]),
      totalItems: Number(rows[0]?.total_items ?? 0n),
    };
  }

  async findBySlug(slug: string, status: string): Promise<VillageDetail | null> {
    const rows = await this.prisma.$queryRaw<VillageRow[]>(Prisma.sql`
      SELECT
        v.slug,
        names.name_ar,
        names.name_en,
        g.slug AS governorate_slug,
        g.name_ar AS governorate_name_ar,
        g.name_en AS governorate_name_en,
        v.municipality,
        v.overview,
        v.elevation_m,
        v.area_km2,
        v.updated_at
      FROM villages v
      INNER JOIN governorates g ON g.id = v.governorate_id
      LEFT JOIN LATERAL (${officialVillageNamesForRow}) names ON TRUE
      WHERE v.slug = ${slug}
        AND v.status = ${status}
        AND v.deleted_at IS NULL
    `);

    const row = rows[0];
    if (!row) return null;

    const [locationRows, relationRows] = await Promise.all([
      this.prisma.$queryRaw<LocationRow[]>(Prisma.sql`
        SELECT vl.latitude, vl.longitude, vl.description, vl.origin
        FROM villages v
        JOIN village_locations vl ON vl.village_id = ANY(${villageFactIdsForRow})
        WHERE v.slug = ${slug}
          AND v.status = ${status}
          AND v.deleted_at IS NULL
          AND vl.status = 'verified'
          AND vl.deleted_at IS NULL
        ORDER BY array_position(${villageFactIdsForRow}, vl.village_id), vl.updated_at DESC, vl.id ASC
        LIMIT 1
      `),
      this.prisma.$queryRaw<GeographicRelationRow[]>(Prisma.sql`
        SELECT gr.place_name_ar, gr.place_name_en, gr.place_type, gr.relation,
               CASE WHEN rv.status = 'verified' AND rv.deleted_at IS NULL THEN rv.slug
               ELSE (SELECT slug FROM (${publishedVillageSuccessor(Prisma.sql`rv.id`)}) active_nearby)
               END AS related_village_slug
        FROM villages v
        JOIN geographic_relations gr ON gr.village_id = ANY(${villageFactIdsForRow})
        LEFT JOIN villages rv ON rv.id = gr.related_village_id
        WHERE v.slug = ${slug}
          AND v.status = ${status}
          AND v.deleted_at IS NULL
          AND gr.status = 'verified'
          AND gr.deleted_at IS NULL
        ORDER BY gr.id ASC
      `),
    ]);

    return this.toDetail(row, locationRows, relationRows);
  }

  private toSummary(row: VillageRow): VillageSummary {
    return {
      slug: row.slug,
      name: { ar: row.name_ar, en: row.name_en },
      governorate: {
        slug: row.governorate_slug,
        nameAr: row.governorate_name_ar,
        nameEn: row.governorate_name_en,
      },
      municipality: row.municipality,
      updatedAt: row.updated_at.toISOString(),
    };
  }

  private toDetail(
    row: VillageRow,
    locations: LocationRow[] = [],
    geographicRelations: GeographicRelationRow[] = [],
  ): VillageDetail {
    return {
      ...this.toSummary(row),
      overview: row.overview ?? null,
      elevationM: row.elevation_m == null ? null : Number(row.elevation_m),
      areaKm2: row.area_km2 == null ? null : Number(row.area_km2),
      locations: locations.map((location) => ({
        latitude: Number(location.latitude),
        longitude: Number(location.longitude),
        description: location.description,
        origin: location.origin,
      })),
      geographicRelations: geographicRelations.map((relation) => ({
        placeNameAr: relation.place_name_ar,
        placeNameEn: relation.place_name_en,
        placeType: relation.place_type,
        relation: relation.relation,
        relatedVillageSlug: relation.related_village_slug,
      })),
    };
  }
}
