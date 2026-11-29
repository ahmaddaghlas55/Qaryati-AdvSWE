export type HistoryDatePrecision = 'year' | 'month' | 'day' | 'decade' | 'century';
export type HistoryEventStatus = 'verified' | 'superseded';

export interface HistoryEventSummary {
  id: string;
  title: string;
  description: string | null;
  eventDate: string;
  datePrecision: HistoryDatePrecision;
  status: HistoryEventStatus;
  sourceId: string;
}

export interface FindHistoryPageArgs {
  villageId: string;
  skip: number;
  take: number;
}

export interface HistoryRepository {
  findVerifiedVillageIdBySlug(slug: string): Promise<string | null>;
  findTimelinePage(args: FindHistoryPageArgs): Promise<{
    items: HistoryEventSummary[];
    totalItems: number;
  }>;
}
