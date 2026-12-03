import { ConflictError, DomainRuleViolationError, ForbiddenError, ValidationError } from '../../shared/errors/app-error';
import { FixedClock } from '../../shared/time/clock';
import type {
  MutationContext,
  ReviewSubmissionCommand,
  SubmissionDraft,
  SubmissionKind,
  SubmissionRecord,
  SubmissionRepository,
} from './submissions.repository';
import { SubmissionsService } from './submissions.service';

const contributor = { userId: '1', role: 'contributor' as const };
const verifier = { userId: '2', role: 'verifier' as const };
const admin = { userId: '3', role: 'admin' as const };
const fixedClock = new FixedClock(new Date('2026-11-28T10:00:00.000Z'));

class MemorySubmissionsRepository implements SubmissionRepository {
  readonly records: SubmissionRecord[] = [];
  readonly audit: Array<{ action: string; oldValue: SubmissionRecord | null; newValue: SubmissionRecord }> = [];
  failNextAudit = false;
  private nextId = 1;

  async create(
    draft: SubmissionDraft,
    actorId: string,
    context: MutationContext,
  ): Promise<SubmissionRecord> {
    const snapshot = this.records.map(copyRecord);
    try {
      if (
        draft.kind === 'population'
        && this.records.some((record) =>
          record.kind === 'population'
          && record.deletedAt === null
          && ['proposed', 'verified', 'disputed'].includes(record.status)
          && record.data.villageId === draft.data.villageId
          && typeof record.data.referenceDate === 'string'
          && record.data.referenceDate.slice(0, 4) === draft.data.referenceDate.slice(0, 4)
          && record.sourceId === draft.data.sourceId)
      ) {
        throw new ConflictError('Population source already recorded for this village and year');
      }

      const conflicts = draft.kind === 'population'
        ? this.records.filter((record) =>
          record.kind === 'population'
          && record.deletedAt === null
          && ['proposed', 'verified', 'disputed'].includes(record.status)
          && record.data.villageId === draft.data.villageId
          && typeof record.data.referenceDate === 'string'
          && record.data.referenceDate.slice(0, 4) === draft.data.referenceDate.slice(0, 4)
          && record.data.value !== draft.data.value
          && record.sourceId !== draft.data.sourceId)
        : [];
      const record = this.fromDraft(draft, actorId, context);
      record.isConflict = conflicts.length > 0;
      this.records.push(record);
      for (const previous of conflicts) {
        const before = copyRecord(previous);
        previous.isConflict = true;
        this.writeAudit('submission.conflict-flagged', before, previous);
      }
      this.writeAudit('submission.created', null, record);
      return copyRecord(record);
    } catch (error) {
      this.records.splice(0, this.records.length, ...snapshot);
      throw error;
    }
  }

  async findById(kind: SubmissionKind, id: string): Promise<SubmissionRecord | null> {
    const record = this.records.find((entry) => entry.kind === kind && entry.id === id);
    return record ? copyRecord(record) : null;
  }

  async findVillageIdBySlug(slug: string): Promise<string | null> {
    const record = this.records.find((entry) =>
      entry.kind === 'village'
      && entry.data.slug === slug
      && entry.deletedAt === null);
    return record?.id ?? null;
  }

  async updatePending(
    id: string,
    draft: SubmissionDraft,
    actorId: string,
    context: MutationContext,
  ): Promise<SubmissionRecord> {
    const record = this.require(draft.kind, id);
    if (record.status !== 'proposed' || record.createdBy !== actorId || record.deletedAt !== null) {
      throw new ConflictError('The proposal is no longer editable');
    }
    const before = copyRecord(record);
    record.data = { ...draft.data };
    record.sourceId = draft.data.sourceId;
    record.updatedAt = context.occurredAt.toISOString();
    this.writeAudit('submission.updated', before, record);
    return copyRecord(record);
  }

  async review(command: ReviewSubmissionCommand): Promise<SubmissionRecord> {
    const record = this.require(command.kind, command.id);
    if (record.status !== command.expectedStatus || record.deletedAt !== null) {
      throw new ConflictError('Submission status changed');
    }
    const before = copyRecord(record);
    if (command.status === 'verified' && record.supersedesId) {
      const previous = this.require(command.kind, record.supersedesId);
      const priorState = copyRecord(previous);
      previous.status = 'superseded';
      previous.reviewedBy = command.actorId;
      previous.reviewedAt = command.reviewedAt.toISOString();
      previous.updatedAt = command.reviewedAt.toISOString();
      this.writeAudit('submission.superseded', priorState, previous);
    }
    record.status = command.status;
    record.reviewedBy = command.actorId;
    record.reviewedAt = command.reviewedAt.toISOString();
    record.reviewNote = command.note;
    record.updatedAt = command.reviewedAt.toISOString();
    if (command.status === 'disputed' && record.kind === 'population') {
      record.isConflict = true;
    }
    this.writeAudit(`submission.${command.status}`, before, record);
    return copyRecord(record);
  }

  async setDeleted(
    kind: SubmissionKind,
    id: string,
    deletedAt: Date | null,
    actorId: string,
    context: MutationContext,
  ): Promise<SubmissionRecord> {
    const record = this.require(kind, id);
    const before = copyRecord(record);
    record.deletedAt = deletedAt?.toISOString() ?? null;
    record.updatedAt = context.occurredAt.toISOString();
    this.writeAudit(deletedAt ? 'submission.removed' : 'submission.restored', before, record);
    void actorId;
    return copyRecord(record);
  }

  seedVerified(draft: SubmissionDraft, creatorId = '1'): SubmissionRecord {
    const record = this.fromDraft(draft, creatorId, {
      requestId: 'seed',
      occurredAt: fixedClock.now(),
    });
    record.status = 'verified';
    this.records.push(record);
    return copyRecord(record);
  }

  private fromDraft(
    draft: SubmissionDraft,
    actorId: string,
    context: MutationContext,
  ): SubmissionRecord {
    const record: SubmissionRecord = {
      id: String(this.nextId++),
      kind: draft.kind,
      status: 'proposed',
      createdBy: actorId,
      sourceId: draft.data.sourceId,
      supersedesId: draft.data.supersedesId,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: context.occurredAt.toISOString(),
      updatedAt: context.occurredAt.toISOString(),
      deletedAt: null,
      isConflict: false,
      data: { ...draft.data },
    };
    return record;
  }

  private require(kind: SubmissionKind, id: string): SubmissionRecord {
    const record = this.records.find((entry) => entry.kind === kind && entry.id === id);
    if (!record) throw new Error('test fixture missing');
    return record;
  }

  private writeAudit(
    action: string,
    oldValue: SubmissionRecord | null,
    newValue: SubmissionRecord,
  ): void {
    if (this.failNextAudit) {
      this.failNextAudit = false;
      throw new Error('audit insert failed');
    }
    this.audit.push({
      action,
      oldValue: oldValue ? copyRecord(oldValue) : null,
      newValue: copyRecord(newValue),
    });
  }
}

function copyRecord(record: SubmissionRecord): SubmissionRecord {
  return { ...record, data: { ...record.data } };
}

function populationInput(overrides: Record<string, unknown> = {}) {
  return {
    villageId: '10',
    value: 100,
    referenceDate: '1990-01-01',
    datePrecision: 'year',
    sourceId: '20',
    ...overrides,
  };
}

describe('SubmissionsService', () => {
  let repository: MemorySubmissionsRepository;
  let service: SubmissionsService;

  beforeEach(() => {
    repository = new MemorySubmissionsRepository();
    service = new SubmissionsService(repository, undefined, fixedClock);
  });

  it('rejects negative and non-integer values and future population dates', async () => {
    await expectAsync(
      service.proposePopulation(populationInput({ value: -1 }), contributor, 'req-1'),
    ).toBeRejectedWithError(ValidationError);
    await expectAsync(
      service.proposePopulation(populationInput({ value: 1.5 }), contributor, 'req-fraction'),
    ).toBeRejectedWithError(ValidationError);
    await expectAsync(
      service.proposePopulation(
        populationInput({ referenceDate: '2026-11-29' }),
        contributor,
        'req-2',
      ),
    ).toBeRejectedWithError('Population reference date cannot be in the future');
    await expectAsync(
      service.proposePopulation(
        populationInput({ referenceDate: '2027-01-01' }),
        contributor,
        'req-future-year',
      ),
    ).toBeRejectedWithError('Population reference date cannot be in the future');
    expect(repository.records).toHaveSize(0);
  });

  it('accepts zero population values', async () => {
    const proposal = await service.proposePopulation(
      populationInput({ value: 0 }),
      contributor,
      'req-zero',
    );
    expect(proposal.data.value).toBe(0);
  });

  it('keeps same-year values from different sources and flags both conflicting records', async () => {
    const first = await service.proposePopulation(
      populationInput(),
      contributor,
      'req-first',
    );
    const second = await service.proposePopulation(
      populationInput({ value: 120, sourceId: '21' }),
      contributor,
      'req-second',
    );

    expect(repository.records).toHaveSize(2);
    expect(first.isConflict).toBeFalse();
    expect(second.isConflict).toBeTrue();
    expect(repository.records.every((record) => record.isConflict)).toBeTrue();
    expect(repository.audit.map((entry) => entry.action)).toContain('submission.conflict-flagged');
  });

  it('rejects a second record for the same village and year from the same source', async () => {
    await service.proposePopulation(populationInput(), contributor, 'req-first');

    await expectAsync(
      service.proposePopulation(
        populationInput({ referenceDate: '1990-06-01', value: 120 }),
        contributor,
        'req-same-source',
      ),
    ).toBeRejectedWithError('Population source already recorded for this village and year');
    expect(repository.records).toHaveSize(1);
  });

  it('resolves population proposals through the village slug', async () => {
    const village = await service.proposeVillage({
      slug: 'beita',
      governorateId: '1',
    }, contributor, 'req-village');
    const population = await service.proposePopulationForSlug('beita', {
      value: 100,
      referenceDate: '1990-01-01',
      datePrecision: 'year',
      sourceId: '20',
    }, contributor, 'req-population');

    expect(population.status).toBe('proposed');
    expect(population.data.villageId).toBe(village.id);
  });

  it('resolves historical event proposals through the village slug', async () => {
    const village = await service.proposeVillage({
      slug: 'beita',
      governorateId: '1',
    }, contributor, 'req-village');
    const event = await service.proposeHistoricalEventForSlug('beita', {
      title: 'Historical event',
      eventDate: '1948-01-01',
      sourceId: '20',
    }, contributor, 'req-event');

    expect(event.status).toBe('proposed');
    expect(event.data.villageId).toBe(village.id);
    expect(event.data.datePrecision).toBe('year');
  });

  it('persists new villages, historical names, and sourced events as proposed', async () => {
    const village = await service.proposeVillage({
      slug: 'beita',
      governorateId: '1',
    }, contributor, 'req-village');
    const name = await service.proposeVillageName({
      villageId: '1',
      value: 'Bayta',
      language: 'en',
      type: 'former',
    }, contributor, 'req-name');
    const event = await service.proposeHistoricalEvent({
      villageId: '1',
      title: 'Historical event',
      eventDate: '1948-01-01',
      sourceId: '20',
    }, contributor, 'req-event');

    expect([village.status, name.status, event.status]).toEqual([
      'proposed',
      'proposed',
      'proposed',
    ]);
    expect(event.sourceId).toBe('20');
  });

  it('resolves a historical name proposal through its village slug', async () => {
    const village = await service.proposeVillage({
      slug: 'beita',
      governorateId: '1',
    }, contributor, 'req-village');
    const name = await service.proposeVillageNameForSlug('beita', {
      value: 'Bayta',
      language: 'en',
      type: 'historical',
      validFrom: '1500',
      validTo: '1917',
    }, contributor, 'req-name');

    expect(name.status).toBe('proposed');
    expect(name.data.villageId).toBe(village.id);
    expect(name.data.isCurrent).toBeFalse();
  });

  it('rejects name proposals for unknown village slugs', async () => {
    await expectAsync(
      service.proposeVillageNameForSlug('missing-village', {
        value: 'Old name',
        language: 'en',
        type: 'historical',
      }, contributor, 'req-name'),
    ).toBeRejectedWithError('Village not found');
  });

  it('requires a different verifier and a reason to reject, retaining rejected submissions', async () => {
    const proposal = await service.proposePopulation(
      populationInput(),
      contributor,
      'req-create',
    );

    await expectAsync(
      service.approve('population', proposal.id, { userId: '1', role: 'admin' }, 'req-self'),
    ).toBeRejectedWithError(ForbiddenError);
    await expectAsync(
      service.reject('population', proposal.id, verifier, 'req-reject', '   '),
    ).toBeRejectedWithError('A rejection reason is required');

    const rejected = await service.reject(
      'population',
      proposal.id,
      verifier,
      'req-reject',
      'Source does not support this value',
    );
    const revision = await service.proposePopulation(
      populationInput({ value: 105 }),
      contributor,
      'req-revision',
    );

    expect(rejected.status).toBe('rejected');
    expect(rejected.reviewNote).toBe('Source does not support this value');
    expect(await repository.findById('population', proposal.id)).not.toBeNull();
    expect(revision.id).not.toBe(proposal.id);
    expect(repository.records).toHaveSize(2);
  });

  it('supersedes a verified fact only when its new proposal is approved', async () => {
    const original = repository.seedVerified({
      kind: 'population',
      data: {
        villageId: '10',
        value: 100,
        referenceDate: '1990-01-01',
        datePrecision: 'year',
        sourceId: '20',
        supersedesId: null,
      },
    });
    const revision = await service.proposePopulation(
      populationInput({ value: 110, sourceId: '21', supersedesId: original.id }),
      contributor,
      'req-revision',
    );

    expect((await repository.findById('population', original.id))?.status).toBe('verified');
    await service.approve('population', revision.id, verifier, 'req-approve');

    expect((await repository.findById('population', original.id))?.status).toBe('superseded');
    expect((await repository.findById('population', revision.id))?.status).toBe('verified');
  });

  it('soft-deletes and restores without changing the review status', async () => {
    const proposal = await service.proposeVillage({
      slug: 'beita',
      governorateId: '1',
    }, contributor, 'req-create');

    await expectAsync(
      service.remove('village', proposal.id, contributor, 'req-forbidden'),
    ).toBeRejectedWithError(ForbiddenError);

    const removed = await service.remove('village', proposal.id, verifier, 'req-remove');
    const restored = await service.restore('village', proposal.id, verifier, 'req-restore');

    expect(removed.status).toBe('proposed');
    expect(removed.deletedAt).not.toBeNull();
    expect(restored.status).toBe('proposed');
    expect(restored.deletedAt).toBeNull();
    expect(repository.audit.map((entry) => entry.action)).toContain('submission.removed');
    expect(repository.audit.map((entry) => entry.action)).toContain('submission.restored');

    const adminProposal = await service.proposeVillage({
      slug: 'another-village',
      governorateId: '1',
    }, contributor, 'req-admin-create');
    const adminRemoved = await service.remove(
      'village',
      adminProposal.id,
      admin,
      'req-admin-remove',
    );
    const adminRestored = await service.restore(
      'village',
      adminProposal.id,
      admin,
      'req-admin-restore',
    );

    expect(adminRemoved.deletedAt).not.toBeNull();
    expect(adminRestored.deletedAt).toBeNull();
  });

  it('edits only the creator’s active proposed row', async () => {
    const proposal = await service.proposeVillage({
      slug: 'beita',
      governorateId: '1',
    }, contributor, 'req-create');
    const updated = await service.updateOwnPending(
      'village',
      proposal.id,
      { slug: 'beita-al-balad', governorateId: '1' },
      contributor,
      'req-update',
    );

    expect(updated.data.slug).toBe('beita-al-balad');
    expect(repository.audit.map((entry) => entry.action)).toContain('submission.updated');
    await expectAsync(
      service.updateOwnPending(
        'village',
        proposal.id,
        { slug: 'other', governorateId: '1' },
        verifier,
        'req-other',
      ),
    ).toBeRejectedWithError(ForbiddenError);
  });

  it('rejects IDs outside the PostgreSQL bigint range before accessing persistence', async () => {
    await expectAsync(service.proposeVillage(
      { slug: 'invalid-id', governorateId: '9223372036854775808' }, contributor, 'req-invalid-id',
    )).toBeRejectedWithError(ValidationError);
    expect(repository.records).toHaveSize(0);
  });

  it('rejects future reference dates when editing a pending population record', async () => {
    const proposal = await service.proposePopulation(populationInput(), contributor, 'req-create');
    await expectAsync(service.updateOwnPending(
      'population', proposal.id, { ...populationInput(), referenceDate: '2099-01-01' },
      contributor, 'req-update',
    )).toBeRejectedWithError(DomainRuleViolationError);
    expect(repository.audit.map((entry) => entry.action)).not.toContain('submission.updated');
  });

  it('does not turn a failed audit write into a successful submission', async () => {
    repository.failNextAudit = true;
    await expectAsync(
      service.proposePopulation(populationInput(), contributor, 'req-audit'),
    ).toBeRejectedWithError('audit insert failed');
    expect(repository.records).toHaveSize(0);
  });
});
