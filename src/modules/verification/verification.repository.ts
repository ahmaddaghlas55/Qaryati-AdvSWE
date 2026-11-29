import type { ReviewDecision, ReviewResource, ReviewStatus } from './verification.schemas';

export interface ReviewRecord {
  id: string;
  createdBy: string;
  status: ReviewStatus;
  supersedesId: string | null;
}

export interface ReviewResult {
  id: string;
  status: ReviewStatus;
  reviewedBy: string;
  reviewedAt: Date;
  reviewNote: string | null;
}

export interface ApplyReviewArgs {
  resource: ReviewResource;
  id: string;
  expectedStatus: ReviewStatus;
  decision: ReviewDecision;
  actorId: string;
  requestId: string | null;
  reviewedAt: Date;
  note: string | null;
}

export interface ReviewRepository {
  findForReview(resource: ReviewResource, id: string): Promise<ReviewRecord | null>;
  applyReview(args: ApplyReviewArgs): Promise<
    | { status: 'updated'; record: ReviewResult }
    | { status: 'conflict' }
  >;
}
