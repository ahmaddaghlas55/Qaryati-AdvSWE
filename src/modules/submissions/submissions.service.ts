import { z } from 'zod';

import type { AuthActor } from '../../shared/auth/auth-actor';
import {
  RoleMutationAuthorization,
  type MutationAuthorizationPort,
} from '../../shared/auth/authorization';
import {
  ConflictError,
  DomainRuleViolationError,
  ForbiddenError,
  InvalidStatusTransitionError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error';
import { SystemClock, type Clock } from '../../shared/time/clock';
import {
  historicalEventSubmissionBodySchema,
  historicalEventSubmissionSchema,
  populationSubmissionBodySchema,
  populationSubmissionSchema,
  requestIdSchema,
  reviewNoteSchema,
  submissionIdSchema,
  villageNameSubmissionBodySchema,
  villageNameSubmissionSchema,
  villageSlugSchema,
  villageSubmissionSchema,
} from './submissions.schemas';
import type {
  MutationContext,
  ReviewSubmissionCommand,
  SubmissionDraft,
  SubmissionKind,
  SubmissionRecord,
  SubmissionRepository,
} from './submissions.repository';

export class SubmissionsService {
  constructor(
    private readonly repository: SubmissionRepository,
    private readonly authorization: MutationAuthorizationPort = new RoleMutationAuthorization(),
    private readonly clock: Clock = new SystemClock(),
  ) {}

  async proposeVillage(
    input: unknown,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    return this.propose(this.parseDraft('village', input), actor, requestId);
  }

  async proposeVillageName(
    input: unknown,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    return this.propose(this.parseDraft('villageName', input), actor, requestId);
  }

  async proposeVillageNameForSlug(
    slug: unknown,
    input: unknown,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    const validSlug = parse(villageSlugSchema, slug, 'Invalid village slug');
    const name = parse(villageNameSubmissionBodySchema, input);
    const villageId = await this.repository.findVillageIdBySlug(validSlug);
    if (!villageId) throw new NotFoundError('Village not found');

    return this.proposeVillageName({ ...name, villageId }, actor, requestId);
  }

  async proposePopulation(
    input: unknown,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    return this.propose(this.parseDraft('population', input), actor, requestId);
  }

  async proposePopulationForSlug(
    slug: unknown,
    input: unknown,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    const validSlug = parse(villageSlugSchema, slug, 'Invalid village slug');
    const population = parse(populationSubmissionBodySchema, input);
    const villageId = await this.repository.findVillageIdBySlug(validSlug);
    if (!villageId) throw new NotFoundError('Village not found');

    return this.proposePopulation({ ...population, villageId }, actor, requestId);
  }

  async proposeHistoricalEvent(
    input: unknown,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    return this.propose(this.parseDraft('historicalEvent', input), actor, requestId);
  }

  async proposeHistoricalEventForSlug(
    slug: unknown,
    input: unknown,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    const validSlug = parse(villageSlugSchema, slug, 'Invalid village slug');
    const event = parse(historicalEventSubmissionBodySchema, input);
    const villageId = await this.repository.findVillageIdBySlug(validSlug);
    if (!villageId) throw new NotFoundError('Village not found');

    return this.proposeHistoricalEvent({ ...event, villageId }, actor, requestId);
  }

  async updateOwnPending(
    kind: SubmissionKind,
    id: string,
    input: unknown,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    const record = await this.getRecord(kind, id);
    this.authorization.assertCanSubmit(actor);

    if (record.createdBy !== actor.userId) {
      throw new ForbiddenError('Only the proposal creator can edit a pending proposal');
    }
    if (record.status !== 'proposed' || record.deletedAt !== null) {
      throw new InvalidStatusTransitionError('Only an active proposed record can be edited');
    }

    const draft = this.parseDraft(kind, input);
    if (draft.kind !== kind) {
      throw new ValidationError('Submission kind does not match the record');
    }
    draft.data.supersedesId = record.supersedesId;
    this.validatePopulationYear(draft);

    return this.repository.updatePending(
      id,
      draft,
      actor.userId,
      this.context(requestId),
    );
  }

  approve(
    kind: SubmissionKind,
    id: string,
    actor: AuthActor,
    requestId: string,
    note?: string,
  ): Promise<SubmissionRecord> {
    return this.review(kind, id, 'verified', actor, requestId, note);
  }

  reject(
    kind: SubmissionKind,
    id: string,
    actor: AuthActor,
    requestId: string,
    reason: string,
  ): Promise<SubmissionRecord> {
    return this.review(kind, id, 'rejected', actor, requestId, reason);
  }

  dispute(
    kind: SubmissionKind,
    id: string,
    actor: AuthActor,
    requestId: string,
    note?: string,
  ): Promise<SubmissionRecord> {
    return this.review(kind, id, 'disputed', actor, requestId, note);
  }

  async remove(
    kind: SubmissionKind,
    id: string,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    const record = await this.getRecord(kind, id);
    this.authorization.assertCanRemove(actor);
    if (record.deletedAt !== null) {
      throw new ConflictError('Record is already removed');
    }

    const context = this.context(requestId);
    return this.repository.setDeleted(
      kind,
      record.id,
      context.occurredAt,
      actor.userId,
      context,
    );
  }

  async restore(
    kind: SubmissionKind,
    id: string,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    const record = await this.getRecord(kind, id);
    this.authorization.assertCanRemove(actor);
    if (record.deletedAt === null) {
      throw new ConflictError('Record is not removed');
    }

    const context = this.context(requestId);
    return this.repository.setDeleted(
      kind,
      record.id,
      null,
      actor.userId,
      context,
    );
  }

  private async propose(
    draft: SubmissionDraft,
    actor: AuthActor,
    requestId: string,
  ): Promise<SubmissionRecord> {
    this.authorization.assertCanSubmit(actor);
    this.validatePopulationYear(draft);
    await this.validateSupersedes(draft);
    return this.repository.create(draft, actor.userId, this.context(requestId));
  }

  private async review(
    kind: SubmissionKind,
    id: string,
    status: 'verified' | 'rejected' | 'disputed',
    actor: AuthActor,
    requestId: string,
    note?: string,
  ): Promise<SubmissionRecord> {
    const record = await this.getRecord(kind, id);
    this.authorization.assertCanReview(actor);
    if (record.createdBy === actor.userId) {
      throw new ForbiddenError('A contributor cannot review their own submission');
    }
    if (record.deletedAt !== null) {
      throw new InvalidStatusTransitionError('Removed records cannot be reviewed');
    }

    const validCurrentStatuses = status === 'disputed'
      ? ['proposed', 'verified']
      : ['proposed', 'disputed'];
    if (!validCurrentStatuses.includes(record.status)) {
      throw new InvalidStatusTransitionError(
        `Cannot change a ${record.status} submission to ${status}`,
      );
    }

    const normalizedNote = note === undefined
      ? null
      : parse(reviewNoteSchema, note, 'Invalid review note') || null;
    if (status === 'rejected' && !normalizedNote) {
      throw new ValidationError('A rejection reason is required');
    }

    const command: ReviewSubmissionCommand = {
      kind,
      id: record.id,
      expectedStatus: record.status as ReviewSubmissionCommand['expectedStatus'],
      status,
      actorId: actor.userId,
      reviewedAt: this.clock.now(),
      note: normalizedNote,
      requestId: this.requestId(requestId),
    };

    return this.repository.review(command);
  }

  private async validateSupersedes(draft: SubmissionDraft): Promise<void> {
    const supersedesId = draft.data.supersedesId;
    if (supersedesId === null) return;

    const previous = await this.repository.findById(draft.kind, supersedesId);
    if (!previous) throw new NotFoundError('Superseded record not found');
    if (previous.status !== 'verified' || previous.deletedAt !== null) {
      throw new DomainRuleViolationError(
        'A revision must target an active verified record of the same kind',
      );
    }
  }

  private validatePopulationYear(draft: SubmissionDraft): void {
    if (draft.kind !== 'population') return;
    const referenceDate = new Date(`${draft.data.referenceDate}T00:00:00.000Z`);
    if (referenceDate > this.clock.now()) {
      throw new DomainRuleViolationError('Population reference date cannot be in the future');
    }
  }

  private async getRecord(kind: SubmissionKind, id: string): Promise<SubmissionRecord> {
    const validId = parse(submissionIdSchema, id, 'Invalid submission ID');
    const record = await this.repository.findById(kind, validId);
    if (!record) throw new NotFoundError('Submission not found');
    return record;
  }

  private context(requestId: string): MutationContext {
    return { requestId: this.requestId(requestId), occurredAt: this.clock.now() };
  }

  private requestId(requestId: string): string {
    return parse(requestIdSchema, requestId, 'A request ID is required');
  }

  private parseDraft(kind: SubmissionKind, input: unknown): SubmissionDraft {
    switch (kind) {
      case 'village': {
        const data = parse(villageSubmissionSchema, input);
        return {
          kind,
          data: {
            slug: data.slug,
            governorateId: data.governorateId,
            municipality: data.municipality ?? null,
            overview: data.overview ?? null,
            elevationM: data.elevationM ?? null,
            areaKm2: data.areaKm2 ?? null,
            sourceId: data.sourceId ?? null,
            supersedesId: data.supersedesId ?? null,
          },
        };
      }
      case 'villageName': {
        const data = parse(villageNameSubmissionSchema, input);
        return {
          kind,
          data: {
            villageId: data.villageId,
            value: data.value,
            valueNormalized: data.valueNormalized ?? null,
            language: data.language,
            type: data.type,
            isCurrent: data.isCurrent,
            validFrom: data.validFrom ?? null,
            validTo: data.validTo ?? null,
            meaningOrOrigin: data.meaningOrOrigin ?? null,
            sourceId: data.sourceId ?? null,
            supersedesId: data.supersedesId ?? null,
          },
        };
      }
      case 'population': {
        const data = parse(populationSubmissionSchema, input);
        return {
          kind,
          data: {
            villageId: data.villageId,
            value: data.value,
            referenceDate: data.referenceDate,
            datePrecision: data.datePrecision,
            sourceId: data.sourceId,
            supersedesId: data.supersedesId ?? null,
          },
        };
      }
      case 'historicalEvent': {
        const data = parse(historicalEventSubmissionSchema, input);
        return {
          kind,
          data: {
            villageId: data.villageId,
            title: data.title,
            description: data.description ?? null,
            eventDate: data.eventDate,
            datePrecision: data.datePrecision,
            sourceId: data.sourceId,
            supersedesId: data.supersedesId ?? null,
          },
        };
      }
    }
  }
}

function parse<T>(schema: z.ZodType<T>, input: unknown, message = 'Invalid submission'): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(message, result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      issue: issue.message,
    })));
  }
  return result.data;
}
