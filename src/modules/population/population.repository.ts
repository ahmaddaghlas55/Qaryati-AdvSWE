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

export interface PopulationReportArgs {
  villageId: string;
  from: string;
  to: string;
}

export interface PopulationReportPoint {
  referenceDate: string;
  value: number;
  isConflict: boolean;
  sourceId: string;
}

export interface PopulationReport {
  data: PopulationReportPoint[];
  from: string;
  to: string;
  absoluteChange: number | null;
  percentChange: number | null;
}

export interface PopulationRepository {
  findVerifiedVillageIdBySlug(slug: string): Promise<string | null>;
  findPage(args: FindPopulationPageArgs): Promise<{
    items: PopulationRecordSummary[];
    totalItems: number;
  }>;
  findReport(args: PopulationReportArgs): Promise<PopulationReport>;
}
