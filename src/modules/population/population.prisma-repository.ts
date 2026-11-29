import type { PrismaClient } from '@prisma/client';

import type {
  FindPopulationPageArgs,
  PopulationDatePrecision,
  PopulationRecordSummary,
  PopulationRepository,
} from './population.repository';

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
      villageId: BigInt(args.villageId),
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
}
