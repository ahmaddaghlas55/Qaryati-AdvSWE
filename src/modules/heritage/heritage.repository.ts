export type LandmarkType =
  | 'archaeological'
  | 'spring'
  | 'religious'
  | 'traditional_building'
  | 'viewpoint'
  | 'other';

export type LandmarkProtectionStatus = 'none' | 'national' | 'unesco_listed' | 'unesco_tentative';
export type CulturalItemCategory = 'craft' | 'food' | 'practice' | 'other';

export interface LandmarkSummary {
  id: string;
  nameAr: string;
  nameEn: string;
  type: LandmarkType;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  protectionStatus: LandmarkProtectionStatus;
  sourceId: string | null;
}

export interface CulturalItemSummary {
  id: string;
  category: CulturalItemCategory;
  nameAr: string;
  nameEn: string;
  description: string | null;
  sourceId: string | null;
}

export interface FindHeritagePageArgs {
  villageId: string;
  skip: number;
  take: number;
}

export interface HeritageRepository {
  findVerifiedVillageIdBySlug(slug: string): Promise<string | null>;
  findLandmarksPage(args: FindHeritagePageArgs): Promise<{
    items: LandmarkSummary[];
    totalItems: number;
  }>;
  findCulturalItemsPage(args: FindHeritagePageArgs): Promise<{
    items: CulturalItemSummary[];
    totalItems: number;
  }>;
}
