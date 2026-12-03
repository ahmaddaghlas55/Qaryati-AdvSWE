import type { PrismaClient } from '@prisma/client';

import { villageFactIds } from '../../shared/db/village-lineage';

import type {
  CulturalItemCategory,
  CulturalItemSummary,
  FindHeritagePageArgs,
  HeritageRepository,
  LandmarkProtectionStatus,
  LandmarkSummary,
  LandmarkType,
} from './heritage.repository';

const landmarkTypes: readonly string[] = [
  'archaeological',
  'spring',
  'religious',
  'traditional_building',
  'viewpoint',
  'other',
];
const protectionStatuses: readonly string[] = ['none', 'national', 'unesco_listed', 'unesco_tentative'];
const culturalCategories: readonly string[] = ['craft', 'food', 'practice', 'other'];

function isLandmarkType(value: string): value is LandmarkType {
  return landmarkTypes.includes(value);
}

function isProtectionStatus(value: string): value is LandmarkProtectionStatus {
  return protectionStatuses.includes(value);
}

function isCulturalCategory(value: string): value is CulturalItemCategory {
  return culturalCategories.includes(value);
}

export class PrismaHeritageRepository implements HeritageRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findVerifiedVillageIdBySlug(slug: string): Promise<string | null> {
    const village = await this.prisma.village.findFirst({
      where: { slug, status: 'verified', deletedAt: null },
      select: { id: true },
    });
    return village?.id.toString() ?? null;
  }

  async findLandmarksPage(
    args: FindHeritagePageArgs,
  ): Promise<{ items: LandmarkSummary[]; totalItems: number }> {
    const where = {
      villageId: { in: await villageFactIds(this.prisma, BigInt(args.villageId)) },
      status: 'verified',
      deletedAt: null,
    };
    const [landmarks, totalItems] = await Promise.all([
      this.prisma.landmark.findMany({
        where,
        select: {
          id: true,
          nameAr: true,
          nameEn: true,
          type: true,
          description: true,
          latitude: true,
          longitude: true,
          protectionStatus: true,
          sourceId: true,
        },
        orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
        skip: args.skip,
        take: args.take,
      }),
      this.prisma.landmark.count({ where }),
    ]);

    return {
      items: landmarks.map((landmark) => ({
        id: landmark.id.toString(),
        nameAr: landmark.nameAr,
        nameEn: landmark.nameEn,
        type: this.toLandmarkType(landmark.type),
        description: landmark.description,
        latitude: landmark.latitude?.toNumber() ?? null,
        longitude: landmark.longitude?.toNumber() ?? null,
        protectionStatus: this.toProtectionStatus(landmark.protectionStatus),
        sourceId: landmark.sourceId?.toString() ?? null,
      })),
      totalItems,
    };
  }

  async findCulturalItemsPage(
    args: FindHeritagePageArgs,
  ): Promise<{ items: CulturalItemSummary[]; totalItems: number }> {
    const where = {
      villageId: { in: await villageFactIds(this.prisma, BigInt(args.villageId)) },
      status: 'verified',
      deletedAt: null,
    };
    const [items, totalItems] = await Promise.all([
      this.prisma.culturalItem.findMany({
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
      this.prisma.culturalItem.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        id: item.id.toString(),
        category: this.toCulturalCategory(item.category),
        nameAr: item.nameAr,
        nameEn: item.nameEn,
        description: item.description,
        sourceId: item.sourceId?.toString() ?? null,
      })),
      totalItems,
    };
  }

  private toLandmarkType(value: string): LandmarkType {
    if (!isLandmarkType(value)) throw new Error(`Unknown landmark type: ${value}`);
    return value;
  }

  private toProtectionStatus(value: string): LandmarkProtectionStatus {
    if (!isProtectionStatus(value)) throw new Error(`Unknown landmark protection status: ${value}`);
    return value;
  }

  private toCulturalCategory(value: string): CulturalItemCategory {
    if (!isCulturalCategory(value)) throw new Error(`Unknown cultural item category: ${value}`);
    return value;
  }
}
