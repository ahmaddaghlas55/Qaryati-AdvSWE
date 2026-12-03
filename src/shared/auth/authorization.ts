import { ForbiddenError } from '../errors/app-error';
import { canReviewRole, isDomainRole, type AuthActor } from './auth-actor';

export interface MutationAuthorizationPort {
  assertCanSubmit(actor: AuthActor): void;
  assertCanReview(actor: AuthActor): void;
  assertCanRemove(actor: AuthActor): void;
}

export class RoleMutationAuthorization implements MutationAuthorizationPort {
  assertCanSubmit(actor: AuthActor): void {
    if (
      !actor.userId
      || !/^[1-9]\d*$/.test(actor.userId)
      || !isDomainRole(actor.role)
    ) {
      throw new ForbiddenError('A valid authenticated actor is required');
    }
  }

  assertCanReview(actor: AuthActor): void {
    this.assertCanSubmit(actor);
    if (!canReviewRole(actor.role)) {
      throw new ForbiddenError('Verifier or admin role is required');
    }
  }

  assertCanRemove(actor: AuthActor): void {
    this.assertCanReview(actor);
  }
}
