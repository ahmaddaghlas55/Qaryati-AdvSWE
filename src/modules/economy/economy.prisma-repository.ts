import type { PrismaClient } from '@prisma/client';

import { villageFactIds } from '../../shared/db/village-lineage';

import type {
  EconomicActivityCategory,
  EconomicActivitySummary,
  EconomyRepository,
  FacilitySummary,
  FacilityType,
  FindEconomyPageArgs,
} from './economy.repository';

const economicCategories: readonly string[] = ['crop', 'craft', 'industry', 'livestock', 'other'];
const facilityTypes: readonly string[] = [
  'school',
  'clinic',
  'library',
  'community_center',
  'park',
  'sports',
  'other',
];

function isEconomicCategory(value: string): value is EconomicActivityCategory {
  return economicCategories.includes(value);
}

function isFacilityType(value: string): value is FacilityType {
  return facilityTypes.includes(value);
}

export class PrismaEconomyRepository implements EconomyRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findVerifiedVillageIdBySlug(slug: string): Promise<string | null> {
    const village = await this.prisma.village.findFirst({
      where: { slug, status: 'verified', deletedAt: null },
      select: { id: true },
    });
    return village?.id.toString() ?? null;
  }

  async findEconomicActivitiesPage(
    args: FindEconomyPageArgs,
  ): Promise<{ items: EconomicActivitySummary[]; totalItems: number }> {
    const where = {
      villageId: { in: await villageFactIds(this.prisma, BigInt(args.villageId)) },
      status: 'verified',
      deletedAt: null,
    };
    const [activities, totalItems] = await Promise.all([
      this.prisma.economicActivity.findMany({
        where,
        select: {
          id: true,
          category: true,
          nameAr: true,
          nameEn: true,
          description: true,
          sourceId: true,
        },
        orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
        skip: args.skip,
        take: args.take,
      }),
      this.prisma.economicActivity.count({ where }),
    ]);

    return {
      items: activities.map((activity) => ({
        id: activity.id.toString(),
        category: this.toEconomicCategory(activity.category),
        nameAr: activity.nameAr,
        nameEn: activity.nameEn,
        description: activity.description,
        sourceId: activity.sourceId?.toString() ?? null,
      })),
      totalItems,
    };
  }

  async findFacilitiesPage(
    args: FindEconomyPageArgs,
  ): Promise<{ items: FacilitySummary[]; totalItems: number }> {
    const where = {
      villageId: { in: await villageFactIds(this.prisma, BigInt(args.villageId)) },
      status: 'verified',
      deletedAt: null,
    };
    const [facilities, totalItems] = await Promise.all([
      this.prisma.facility.findMany({
        where,
        select: {
          id: true,
          type: true,
          nameAr: true,
          nameEn: true,
          sourceId: true,
        },
        orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
        skip: args.skip,
        take: args.take,
      }),
      this.prisma.facility.count({ where }),
    ]);

    return {
      items: facilities.map((facility) => ({
        id: facility.id.toString(),
        type: this.toFacilityType(facility.type),
        nameAr: facility.nameAr,
        nameEn: facility.nameEn,
        sourceId: facility.sourceId?.toString() ?? null,
      })),
      totalItems,
    };
  }

  private toEconomicCategory(value: string): EconomicActivityCategory {
    if (!isEconomicCategory(value)) throw new Error(`Unknown economic activity category: ${value}`);
    return value;
  }

  private toFacilityType(value: string): FacilityType {
    if (!isFacilityType(value)) throw new Error(`Unknown facility type: ${value}`);
    return value;
  }
}
