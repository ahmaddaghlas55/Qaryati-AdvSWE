export type PopulationDatePrecision = 'year' | 'month' | 'day' | 'decade' | 'century';

export interface PopulationRecordSummary {
  id: string;
  value: number;
  referenceDate: string;
  datePrecision: PopulationDatePrecision;
  isConflict: boolean;
  sourceId: string;
}

export interface FindPopulationPageArgs {
  villageId: string;
  skip: number;
  take: number;
}

export interface PopulationRepository {
  findVerifiedVillageIdBySlug(slug: string): Promise<string | null>;
  findPage(args: FindPopulationPageArgs): Promise<{
    items: PopulationRecordSummary[];
    totalItems: number;
  }>;
}
