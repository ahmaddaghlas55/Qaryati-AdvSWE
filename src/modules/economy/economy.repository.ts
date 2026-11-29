export type EconomicActivityCategory = 'crop' | 'craft' | 'industry' | 'livestock' | 'other';
export type FacilityType =
  | 'school'
  | 'clinic'
  | 'library'
  | 'community_center'
  | 'park'
  | 'sports'
  | 'other';

export interface EconomicActivitySummary {
  id: string;
  category: EconomicActivityCategory;
  nameAr: string;
  nameEn: string;
  description: string | null;
  sourceId: string | null;
}

export interface FacilitySummary {
  id: string;
  type: FacilityType;
  nameAr: string;
  nameEn: string;
  sourceId: string | null;
}

export interface FindEconomyPageArgs {
  villageId: string;
  skip: number;
  take: number;
}

export interface EconomyRepository {
  findVerifiedVillageIdBySlug(slug: string): Promise<string | null>;
  findEconomicActivitiesPage(args: FindEconomyPageArgs): Promise<{
    items: EconomicActivitySummary[];
    totalItems: number;
  }>;
  findFacilitiesPage(args: FindEconomyPageArgs): Promise<{
    items: FacilitySummary[];
    totalItems: number;
  }>;
}
