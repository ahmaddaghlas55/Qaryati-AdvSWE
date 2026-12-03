import type { PrismaClient } from '@prisma/client';

import { villageFactIds } from '../../shared/db/village-lineage';

import type {
  FindHistoryPageArgs,
  HistoryDatePrecision,
  HistoryEventStatus,
  HistoryEventSummary,
  HistoryRepository,
} from './history.repository';

const datePrecisions: readonly string[] = ['year', 'month', 'day', 'decade', 'century'];

function isHistoryDatePrecision(value: string): value is HistoryDatePrecision {
  return datePrecisions.includes(value);
}

function isHistoryEventStatus(value: string): value is HistoryEventStatus {
  return value === 'verified' || value === 'superseded';
}

export class PrismaHistoryRepository implements HistoryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findVerifiedVillageIdBySlug(slug: string): Promise<string | null> {
    const village = await this.prisma.village.findFirst({
      where: { slug, status: 'verified', deletedAt: null },
      select: { id: true },
    });
    return village?.id.toString() ?? null;
  }

  async findTimelinePage(
    args: FindHistoryPageArgs,
  ): Promise<{ items: HistoryEventSummary[]; totalItems: number }> {
    const where = {
      villageId: { in: await villageFactIds(this.prisma, BigInt(args.villageId)) },
      status: { in: ['verified', 'superseded'] },
      deletedAt: null,
    };
    const [events, totalItems] = await Promise.all([
      this.prisma.historicalEvent.findMany({
        where,
        select: {
          id: true,
          title: true,
          description: true,
          eventDate: true,
          datePrecision: true,
          status: true,
          sourceId: true,
        },
        orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
        skip: args.skip,
        take: args.take,
      }),
      this.prisma.historicalEvent.count({ where }),
    ]);

    return {
      items: events.map((event) => ({
        id: event.id.toString(),
        title: event.title,
        description: event.description,
        eventDate: event.eventDate.toISOString().slice(0, 10),
        datePrecision: this.toDatePrecision(event.datePrecision),
        status: this.toStatus(event.status),
        sourceId: event.sourceId.toString(),
      })),
      totalItems,
    };
  }

  private toDatePrecision(value: string): HistoryDatePrecision {
    if (!isHistoryDatePrecision(value)) {
      throw new Error(`Unknown history date precision: ${value}`);
    }
    return value;
  }

  private toStatus(value: string): HistoryEventStatus {
    if (!isHistoryEventStatus(value)) {
      throw new Error(`Unexpected public history status: ${value}`);
    }
    return value;
  }
}
