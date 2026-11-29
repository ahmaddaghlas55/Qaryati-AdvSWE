export const SUBMISSION_KINDS = [
  'village',
  'villageName',
  'population',
  'historicalEvent',
] as const;

export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];
export type ReviewStatus = 'proposed' | 'verified' | 'disputed' | 'rejected' | 'superseded';
export type DatePrecision = 'year' | 'month' | 'day' | 'decade' | 'century';

export interface MutationContext {
  requestId: string;
  occurredAt: Date;
}

export interface VillageSubmissionData {
  slug: string;
  governorateId: string;
  municipality: string | null;
  overview: string | null;
  elevationM: number | null;
  areaKm2: number | null;
  sourceId: string | null;
  supersedesId: string | null;
}

export interface VillageNameSubmissionData {
  villageId: string;
  value: string;
  valueNormalized: string | null;
  language: 'ar' | 'en';
  type: 'official' | 'alternative' | 'transliteration' | 'former' | 'historical';
  isCurrent: boolean;
  validFrom: string | null;
  validTo: string | null;
  meaningOrOrigin: string | null;
  sourceId: string | null;
  supersedesId: string | null;
}

export interface PopulationSubmissionData {
  villageId: string;
  value: number;
  referenceDate: string;
  datePrecision: DatePrecision;
  sourceId: string;
  supersedesId: string | null;
}

export interface HistoricalEventSubmissionData {
  villageId: string;
  title: string;
  description: string | null;
  eventDate: string;
  datePrecision: DatePrecision;
  sourceId: string;
  supersedesId: string | null;
}

export type SubmissionDraft =
  | { kind: 'village'; data: VillageSubmissionData }
  | { kind: 'villageName'; data: VillageNameSubmissionData }
  | { kind: 'population'; data: PopulationSubmissionData }
  | { kind: 'historicalEvent'; data: HistoricalEventSubmissionData };

export interface SubmissionRecord {
  id: string;
  kind: SubmissionKind;
  status: ReviewStatus;
  createdBy: string;
  sourceId: string | null;
  supersedesId: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  isConflict: boolean;
  data: Record<string, string | number | boolean | null>;
}

export interface ReviewSubmissionCommand {
  kind: SubmissionKind;
  id: string;
  expectedStatus: 'proposed' | 'verified' | 'disputed';
  status: 'verified' | 'rejected' | 'disputed';
  actorId: string;
  reviewedAt: Date;
  note: string | null;
  requestId: string;
}

export interface SubmissionRepository {
  findVillageIdBySlug(slug: string): Promise<string | null>;
  create(
    draft: SubmissionDraft,
    actorId: string,
    context: MutationContext,
  ): Promise<SubmissionRecord>;
  findById(kind: SubmissionKind, id: string): Promise<SubmissionRecord | null>;
  updatePending(
    id: string,
    draft: SubmissionDraft,
    actorId: string,
    context: MutationContext,
  ): Promise<SubmissionRecord>;
  review(command: ReviewSubmissionCommand): Promise<SubmissionRecord>;
  setDeleted(
    kind: SubmissionKind,
    id: string,
    deletedAt: Date | null,
    actorId: string,
    context: MutationContext,
  ): Promise<SubmissionRecord>;
}
