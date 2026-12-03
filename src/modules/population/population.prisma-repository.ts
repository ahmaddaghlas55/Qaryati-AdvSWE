import { Prisma, type PrismaClient } from '@prisma/client';

import { villageFactIds } from '../../shared/db/village-lineage';

import type {
  FindPopulationPageArgs,
  PopulationDatePrecision,
  PopulationRecordSummary,
  PopulationRepository,
  PopulationReport,
  PopulationReportArgs,
} from './population.repository';

interface PopulationReportRow {
  reference_date: Date;
  value: number;
  is_conflict: boolean;
  source_id: bigint;
}

export class PrismaPopulationRepository implements PopulationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findVerifiedVillageIdBySlug(slug: string): Promise<string | null> {
    const village = await this.prisma.village.findFirst({
      where: { slug, status: 'verified', deletedAt: null },
      select: { id: true },
    });
    return village?.id.toString() ?? null;
  }

  async findPage(
    args: FindPopulationPageArgs,
  ): Promise<{ items: PopulationRecordSummary[]; totalItems: number }> {
    const where = {
      villageId: { in: await villageFactIds(this.prisma, BigInt(args.villageId)) },
      status: 'verified',
      deletedAt: null,
    };
    const [records, totalItems] = await Promise.all([
      this.prisma.populationRecord.findMany({
        where,
        select: {
          id: true,
          value: true,
          referenceDate: true,
          datePrecision: true,
          isConflict: true,
          sourceId: true,
        },
        orderBy: [{ referenceDate: 'desc' }, { id: 'desc' }],
        skip: args.skip,
        take: args.take,
      }),
      this.prisma.populationRecord.count({ where }),
    ]);

    return {
      items: records.map((record) => ({
        id: record.id.toString(),
        value: record.value,
        referenceDate: record.referenceDate.toISOString().slice(0, 10),
        datePrecision: record.datePrecision as PopulationDatePrecision,
        isConflict: record.isConflict,
        sourceId: record.sourceId.toString(),
      })),
      totalItems,
    };
  }

  async findReport(args: PopulationReportArgs): Promise<PopulationReport> {
    const villageIds = await villageFactIds(this.prisma, BigInt(args.villageId));
    const rows = await this.prisma.$queryRaw<PopulationReportRow[]>(Prisma.sql`
      SELECT reference_date, value, is_conflict, source_id
      FROM population_records
      WHERE village_id = ANY(${villageIds}::bigint[])
        AND status = 'verified'
        AND deleted_at IS NULL
        AND reference_date >= ${new Date(`${args.from}T00:00:00.000Z`)}
        AND reference_date <= ${new Date(`${args.to}T23:59:59.999Z`)}
      ORDER BY reference_date ASC, id ASC
    `);
    const data = rows.map((row) => ({
      referenceDate: row.reference_date.toISOString().slice(0, 10),
      value: row.value,
      isConflict: row.is_conflict,
      sourceId: row.source_id.toString(),
    }));
    const first = data[0]?.value;
    const last = data[data.length - 1]?.value;
    const absoluteChange =
      first !== undefined && last !== undefined ? last - first : null;
    const percentChange =
      first !== undefined && first !== 0 && last !== undefined
        ? ((last - first) / first) * 100
        : null;
    return {
      data,
      from: args.from,
      to: args.to,
      absoluteChange,
      percentChange,
    };
  }
}
