import type { AuthActor } from '../../shared/auth/auth-actor';
import { RoleMutationAuthorization } from '../../shared/auth/authorization';
import {
  ConflictError,
  ForbiddenError,
  InvalidStatusTransitionError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from '../../shared/errors/app-error';
import { SystemClock, type Clock } from '../../shared/time/clock';
import type { ReviewRepository } from './verification.repository';
import type { ReviewDecision, ReviewResource, ReviewStatus } from './verification.schemas';

const transitions: Record<ReviewStatus, readonly ReviewDecision[]> = {
  proposed: ['verified', 'rejected', 'disputed'],
  disputed: ['verified', 'rejected'],
  verified: ['disputed'],
  rejected: [],
  superseded: [],
};

export class VerificationService {
  constructor(
    private readonly repository: ReviewRepository,
    private readonly clock: Clock = new SystemClock(),
    private readonly authorization = new RoleMutationAuthorization(),
  ) {}

  async review(
    resource: ReviewResource,
    id: string,
    decision: ReviewDecision,
    note: string | undefined,
    actor: AuthActor | null,
    requestId?: string,
  ) {
    if (!actor) throw new UnauthenticatedError();
    this.authorization.assertCanReview(actor);

    if (decision === 'rejected' && !note?.trim()) {
      throw new ValidationError('A reason is required when rejecting a proposal');
    }

    const record = await this.repository.findForReview(resource, id);
    if (!record) throw new NotFoundError('Proposal not found');
    if (record.createdBy === actor.userId) {
      throw new ForbiddenError('Reviewers cannot review their own proposals');
    }
    if (!transitions[record.status].includes(decision)) {
      throw new InvalidStatusTransitionError();
    }

    const result = await this.repository.applyReview({
      resource,
      id,
      expectedStatus: record.status,
      decision,
      actorId: actor.userId,
      requestId: requestId ?? null,
      reviewedAt: this.clock.now(),
      note: note?.trim() || null,
    });
    if (result.status === 'conflict') {
      throw new ConflictError('Proposal changed while it was being reviewed');
    }
    return result.record;
  }
}
