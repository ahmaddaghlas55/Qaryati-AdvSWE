import { Prisma, PrismaClient } from '@prisma/client';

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
    const searchFilter = query.search
      ? Prisma.sql`
          AND (
            v.slug ILIKE ${`%${query.search}%`}
            OR v.municipality ILIKE ${`%${query.search}%`}
            OR EXISTS (
              SELECT 1
              FROM village_names vn_search
              WHERE vn_search.village_id = v.id
                AND vn_search.deleted_at IS NULL
                AND vn_search.status IN ('verified', 'superseded')
                AND (
                  vn_search.value ILIKE ${`%${query.search}%`}
                  OR vn_search.value_normalized ILIKE ${`%${query.search}%`}
                )
            )
          )
        `
      : Prisma.empty;
    const orderBy = buildVillageOrderBy(query.sort, query.order);

    const [countRows, pageRows] = await this.prisma.$transaction([
      this.prisma.$queryRaw<CountRow[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS total_items
        FROM villages v
        INNER JOIN governorates g ON g.id = v.governorate_id
        WHERE v.status = ${query.status}
          AND v.deleted_at IS NULL
          ${governorateFilter}
          ${searchFilter}
      `),
      this.prisma.$queryRaw<VillageRow[]>(Prisma.sql`
        WITH page AS MATERIALIZED (
          SELECT v.id, v.slug, v.municipality, v.updated_at,
                 g.slug AS governorate_slug,
                 g.name_ar AS governorate_name_ar,
                 g.name_en AS governorate_name_en
          FROM villages v
          INNER JOIN governorates g ON g.id = v.governorate_id
          WHERE v.status = ${query.status}
            AND v.deleted_at IS NULL
            ${governorateFilter}
            ${searchFilter}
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
        LEFT JOIN LATERAL (
          SELECT MAX(vn.value) FILTER (WHERE vn.language = 'ar') AS name_ar,
                 MAX(vn.value) FILTER (WHERE vn.language = 'en') AS name_en
          FROM village_names vn
          WHERE vn.village_id = v.id
            AND vn.is_current = TRUE
            AND vn.type = 'official'
            AND vn.status = 'verified'
            AND vn.deleted_at IS NULL
        ) names ON TRUE
        ORDER BY ${orderBy}
      `),
    ]);

    return {
      items: pageRows.map((row) => this.toSummary(row)),
      totalItems: Number(countRows[0]?.total_items ?? 0n),
    };
  }

  async findBySlug(slug: string, status: string): Promise<VillageDetail | null> {
    const rows = await this.prisma.$queryRaw<VillageRow[]>(Prisma.sql`
      SELECT
        v.slug,
        MAX(vn.value) FILTER (WHERE vn.language = 'ar') AS name_ar,
        MAX(vn.value) FILTER (WHERE vn.language = 'en') AS name_en,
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
      LEFT JOIN village_names vn
        ON vn.village_id = v.id
        AND vn.is_current = TRUE
        AND vn.type = 'official'
        AND vn.status = 'verified'
        AND vn.deleted_at IS NULL
      WHERE v.slug = ${slug}
        AND v.status = ${status}
        AND v.deleted_at IS NULL
      GROUP BY
        v.id, v.slug, g.slug, g.name_ar, g.name_en, v.municipality,
        v.overview, v.elevation_m, v.area_km2, v.updated_at
    `);

    const row = rows[0];
    if (!row) return null;

    const [locationRows, relationRows] = await Promise.all([
      this.prisma.$queryRaw<LocationRow[]>(Prisma.sql`
        SELECT vl.latitude, vl.longitude, vl.description, vl.origin
        FROM village_locations vl
        INNER JOIN villages v ON v.id = vl.village_id
        WHERE v.slug = ${slug}
          AND v.status = ${status}
          AND v.deleted_at IS NULL
          AND vl.status = 'verified'
          AND vl.deleted_at IS NULL
        ORDER BY vl.updated_at DESC, vl.id ASC
      `),
      this.prisma.$queryRaw<GeographicRelationRow[]>(Prisma.sql`
        SELECT gr.place_name_ar, gr.place_name_en, gr.place_type, gr.relation,
               rv.slug AS related_village_slug
        FROM geographic_relations gr
        INNER JOIN villages v ON v.id = gr.village_id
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
