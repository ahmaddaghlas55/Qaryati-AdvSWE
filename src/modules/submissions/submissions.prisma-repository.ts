import { Prisma, PrismaClient } from '@prisma/client';

import { assertVillageFactLineage, publishedVillageSuccessor, villageFactIds } from '../../shared/db/village-lineage';
import { UnitOfWork } from '../../shared/db/unit-of-work';
import {
  ConflictError,
  NotFoundError,
} from '../../shared/errors/app-error';
import type {
  HistoricalEventSubmissionData,
  MutationContext,
  PopulationSubmissionData,
  ReviewSubmissionCommand,
  SubmissionDraft,
  SubmissionKind,
  SubmissionRecord,
  SubmissionRepository,
  VillageNameSubmissionData,
  VillageSubmissionData,
} from './submissions.repository';

type DbClient = PrismaClient | Prisma.TransactionClient;
type CommonRow = {
  id: bigint;
  status: string;
  supersedesId: bigint | null;
  sourceId: bigint | null;
  createdBy: bigint;
  reviewedBy: bigint | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export class PrismaSubmissionRepository implements SubmissionRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly unitOfWork: UnitOfWork = new UnitOfWork(prisma),
  ) {}

  async findVillageIdBySlug(slug: string): Promise<string | null> {
    const current = await this.prisma.village.findFirst({
      where: { slug, deletedAt: null, status: 'verified' },
      select: { id: true },
    });
    if (current) return current.id.toString();
    const village = await this.prisma.village.findFirst({
      where: { slug, deletedAt: null, status: 'proposed' },
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    return village?.id.toString() ?? null;
  }

  async findById(kind: SubmissionKind, id: string): Promise<SubmissionRecord | null> {
    return this.findRecord(this.prisma, kind, id);
  }

  async create(
    draft: SubmissionDraft,
    actorId: string,
    context: MutationContext,
  ): Promise<SubmissionRecord> {
    try {
      return await this.unitOfWork.run(async (tx) => {
        await this.assertLinkedRevision(tx, draft, draft.data.supersedesId);
        const normalized = await this.normalizePopulationVillage(tx, draft);
        const populationConflicts = normalized.kind === 'population'
          ? await this.findPopulationConflicts(tx, normalized.data)
          : [];
        const record = await this.createRecord(
          tx,
          normalized,
          actorId,
          context,
          populationConflicts.length > 0,
        );

        await this.flagPopulationConflicts(tx, populationConflicts, actorId, context);

        await this.writeAudit(
          tx,
          normalized.kind,
          record.id,
          'submission.created',
          actorId,
          context,
          null,
          record,
        );
        return record;
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictError('Submission violates an active-record uniqueness rule');
      }
      if (isPrismaError(error, 'P2003')) {
        throw new NotFoundError('A referenced village, source, governorate, or actor was not found');
      }
      throw error;
    }
  }

  async updatePending(
    id: string,
    draft: SubmissionDraft,
    actorId: string,
    context: MutationContext,
  ): Promise<SubmissionRecord> {
    try {
      return await this.unitOfWork.run(async (tx) => {
        const before = await this.requireRecord(tx, draft.kind, id);
        if (
          before.status !== 'proposed'
          || before.createdBy !== actorId
          || before.deletedAt !== null
        ) {
          throw new ConflictError('The proposal is no longer editable');
        }

        await this.assertLinkedRevision(tx, draft, before.supersedesId);
        const normalized = await this.normalizePopulationVillage(tx, draft);
        const populationConflicts = normalized.kind === 'population'
          ? await this.findPopulationConflicts(tx, normalized.data, BigInt(id))
          : [];
        const updated = await this.updatePendingRecord(
          tx, normalized, id, actorId, context, Boolean(before.isConflict) || populationConflicts.length > 0,
        );
        await this.flagPopulationConflicts(tx, populationConflicts, actorId, context);
        await this.writeAudit(
          tx,
          draft.kind,
          id,
          'submission.updated',
          actorId,
          context,
          before,
          updated,
        );
        return updated;
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictError('Submission violates an active-record uniqueness rule');
      }
      if (isPrismaError(error, 'P2003')) {
        throw new NotFoundError('A referenced village or source was not found');
      }
      throw error;
    }
  }

  async review(command: ReviewSubmissionCommand): Promise<SubmissionRecord> {
    try {
      return await this.unitOfWork.run(async (tx) => {
        const before = await this.requireRecord(tx, command.kind, command.id);
        if (
          before.status !== command.expectedStatus
          || before.deletedAt !== null
        ) {
          throw new ConflictError('Submission status changed before review completed');
        }

        let supersededBefore: SubmissionRecord | null = null;
        let supersededAfter: SubmissionRecord | null = null;
        if (command.status === 'verified' && before.supersedesId !== null) {
          supersededBefore = await this.requireRecord(
            tx,
            command.kind,
            before.supersedesId,
          );
          if (
            supersededBefore.status !== 'verified'
            || supersededBefore.deletedAt !== null
          ) {
            throw new ConflictError('The record being superseded is no longer active');
          }
          supersededAfter = await this.markSuperseded(
            tx,
            command.kind,
            supersededBefore,
            command,
          );
        }

        const updated = await this.updateReviewStatus(tx, before, command);
        if (supersededBefore && supersededAfter) {
          await this.writeAudit(
            tx,
            command.kind,
            supersededAfter.id,
            'submission.superseded',
            command.actorId,
            { requestId: command.requestId, occurredAt: command.reviewedAt },
            supersededBefore,
            supersededAfter,
          );
        }
        await this.writeAudit(
          tx,
          command.kind,
          updated.id,
          `submission.${command.status}`,
          command.actorId,
          { requestId: command.requestId, occurredAt: command.reviewedAt },
          before,
          updated,
        );
        return updated;
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictError('The reviewed record violates an active-record uniqueness rule');
      }
      if (isPrismaError(error, 'P2003')) {
        throw new NotFoundError('The reviewing actor was not found');
      }
      throw error;
    }
  }

  async setDeleted(
    kind: SubmissionKind,
    id: string,
    deletedAt: Date | null,
    actorId: string,
    context: MutationContext,
  ): Promise<SubmissionRecord> {
    try {
      return await this.unitOfWork.run(async (tx) => {
        const before = await this.requireRecord(tx, kind, id);
        if ((deletedAt === null) === (before.deletedAt === null)) {
          throw new ConflictError('Record deletion state changed before the request completed');
        }
        const updated = await this.updateDeletedState(tx, before, deletedAt, context);
        await this.writeAudit(
          tx,
          kind,
          id,
          deletedAt === null ? 'submission.restored' : 'submission.removed',
          actorId,
          context,
          before,
          updated,
        );
        return updated;
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictError('Restoring this record would violate an active uniqueness rule');
      }
      if (isPrismaError(error, 'P2003')) {
        throw new NotFoundError('The acting user was not found');
      }
      throw error;
    }
  }

  private async flagPopulationConflicts(
    tx: Prisma.TransactionClient,
    populationConflicts: Prisma.PopulationRecordGetPayload<object>[],
    actorId: string,
    context: MutationContext,
  ): Promise<void> {
    for (const previous of populationConflicts) {
      if (previous.isConflict) continue;
      const updated = await tx.populationRecord.update({
        where: { id: previous.id },
        data: { isConflict: true, updatedAt: context.occurredAt },
      });
      const before = this.toPopulationRecord(previous);
      const after = this.toPopulationRecord(updated);
      await this.writeAudit(
        tx,
        'population',
        after.id,
        'submission.conflict-flagged',
        actorId,
        context,
        before,
        after,
      );
    }
  }

  private async assertLinkedRevision(
    tx: Prisma.TransactionClient,
    draft: SubmissionDraft,
    predecessorId: string | null,
  ): Promise<void> {
    if (!predecessorId || (draft.kind !== 'villageName' && draft.kind !== 'historicalEvent')) return;
    const previous = await this.requireRecord(tx, draft.kind, predecessorId);
    await assertVillageFactLineage(tx, draft.data.villageId, String(previous.data.villageId));
  }

  private async normalizePopulationVillage(
    tx: Prisma.TransactionClient,
    draft: SubmissionDraft,
  ): Promise<SubmissionDraft> {
    if (draft.kind !== 'population') return draft;
    const requested = BigInt(draft.data.villageId);
    const [active] = await tx.$queryRaw<{ id: bigint }[]>`
      SELECT id FROM villages
      WHERE id = ${requested} AND deleted_at IS NULL
        AND (status = 'verified' OR (status = 'proposed' AND supersedes_id IS NULL))
      FOR UPDATE
    `;
    if (active) return draft;

    // Serialize edits on the current row even when an older client submits a predecessor ID.
    const lockSuccessor = () => tx.$queryRaw<{ id: bigint }[]>`
      SELECT destination.id
      FROM villages origin
      CROSS JOIN LATERAL (
        ${publishedVillageSuccessor(Prisma.sql`CASE
          WHEN origin.status = 'proposed' THEN COALESCE(origin.supersedes_id, origin.id)
          ELSE origin.id END`)}
      ) published
      JOIN villages destination ON destination.id = published.id
      WHERE origin.id = ${requested} AND destination.status = 'verified'
        AND destination.deleted_at IS NULL
      FOR UPDATE OF destination
    `;
    // A publisher can change the selected row while the lock is waiting.
    // Resolve once more with a new READ COMMITTED statement snapshot.
    const [resolved] = await lockSuccessor();
    const successor = resolved ?? (await lockSuccessor())[0];
    if (!successor) throw new NotFoundError('No active village was found for this population record');
    return { ...draft, data: { ...draft.data, villageId: successor.id.toString() } };
  }

  private async findPopulationConflicts(
    tx: Prisma.TransactionClient,
    data: PopulationSubmissionData,
    excludedId?: bigint,
  ) {
    const villageIds = await villageFactIds(tx, BigInt(data.villageId));
    const excludedIds = [
      ...(excludedId === undefined ? [] : [excludedId]),
      ...(data.supersedesId === null ? [] : [BigInt(data.supersedesId)]),
    ];
    if (data.supersedesId !== null && !await tx.populationRecord.findFirst({
      where: { id: BigInt(data.supersedesId), villageId: { in: villageIds } },
      select: { id: true },
    })) {
      throw new ConflictError('The population record being replaced belongs to a different village');
    }
    const year = Number(data.referenceDate.slice(0, 4));
    const start = new Date(Date.UTC(year, 0, 1));
    const end = new Date(Date.UTC(year + 1, 0, 1));
    const existingFromSource = await tx.populationRecord.findFirst({
      where: {
        id: { notIn: excludedIds },
        villageId: { in: villageIds },
        referenceDate: { gte: start, lt: end },
        sourceId: BigInt(data.sourceId),
        status: { in: ['proposed', 'verified', 'disputed'] },
        deletedAt: null,
      },
      select: { id: true },
    });
    if (existingFromSource) {
      throw new ConflictError('Population source already recorded for this village and year');
    }

    return tx.populationRecord.findMany({
      where: {
        id: { notIn: excludedIds },
        villageId: { in: villageIds },
        referenceDate: { gte: start, lt: end },
        value: { not: data.value },
        sourceId: { not: BigInt(data.sourceId) },
        status: { in: ['proposed', 'verified', 'disputed'] },
        deletedAt: null,
      },
    });
  }

  private async createRecord(
    tx: Prisma.TransactionClient,
    draft: SubmissionDraft,
    actorId: string,
    context: MutationContext,
    isConflict: boolean,
  ): Promise<SubmissionRecord> {
    const common = {
      status: 'proposed',
      createdBy: BigInt(actorId),
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: context.occurredAt,
      updatedAt: context.occurredAt,
    };

    switch (draft.kind) {
      case 'village': {
        const row = await tx.village.create({
          data: {
            ...common,
            slug: draft.data.slug,
            governorateId: BigInt(draft.data.governorateId),
            municipality: draft.data.municipality,
            overview: draft.data.overview,
            elevationM: draft.data.elevationM,
            areaKm2: draft.data.areaKm2,
            sourceId: toBigInt(draft.data.sourceId),
            supersedesId: toBigInt(draft.data.supersedesId),
          },
        });
        return this.toVillageRecord(row);
      }
      case 'villageName': {
        const row = await tx.villageName.create({
          data: {
            ...common,
            villageId: BigInt(draft.data.villageId),
            value: draft.data.value,
            valueNormalized: draft.data.valueNormalized,
            language: draft.data.language,
            type: draft.data.type,
            isCurrent: draft.data.isCurrent,
            validFrom: draft.data.validFrom,
            validTo: draft.data.validTo,
            meaningOrOrigin: draft.data.meaningOrOrigin,
            sourceId: toBigInt(draft.data.sourceId),
            supersedesId: toBigInt(draft.data.supersedesId),
          },
        });
        return this.toVillageNameRecord(row);
      }
      case 'population': {
        const row = await tx.populationRecord.create({
          data: {
            ...common,
            villageId: BigInt(draft.data.villageId),
            value: draft.data.value,
            referenceDate: toDate(draft.data.referenceDate),
            datePrecision: draft.data.datePrecision,
            isConflict,
            sourceId: BigInt(draft.data.sourceId),
            supersedesId: toBigInt(draft.data.supersedesId),
          },
        });
        return this.toPopulationRecord(row);
      }
      case 'historicalEvent': {
        const row = await tx.historicalEvent.create({
          data: {
            ...common,
            villageId: BigInt(draft.data.villageId),
            title: draft.data.title,
            description: draft.data.description,
            eventDate: toDate(draft.data.eventDate),
            datePrecision: draft.data.datePrecision,
            sourceId: BigInt(draft.data.sourceId),
            supersedesId: toBigInt(draft.data.supersedesId),
          },
        });
        return this.toHistoricalEventRecord(row);
      }
    }
  }

  private async updatePendingRecord(
    tx: Prisma.TransactionClient,
    draft: SubmissionDraft,
    id: string,
    actorId: string,
    context: MutationContext,
    isConflict: boolean,
  ): Promise<SubmissionRecord> {
    const commonWhere = {
      id: BigInt(id),
      status: 'proposed',
      createdBy: BigInt(actorId),
      deletedAt: null,
    };
    switch (draft.kind) {
      case 'village': {
        const changed = await tx.village.updateMany({
          where: commonWhere,
          data: {
            slug: draft.data.slug,
            governorateId: BigInt(draft.data.governorateId),
            municipality: draft.data.municipality,
            overview: draft.data.overview,
            elevationM: draft.data.elevationM,
            areaKm2: draft.data.areaKm2,
            sourceId: toBigInt(draft.data.sourceId),
            updatedAt: context.occurredAt,
          },
        });
        this.assertUpdated(changed.count);
        return this.requireRecord(tx, draft.kind, id);
      }
      case 'villageName': {
        const changed = await tx.villageName.updateMany({
          where: commonWhere,
          data: {
            villageId: BigInt(draft.data.villageId),
            value: draft.data.value,
            valueNormalized: draft.data.valueNormalized,
            language: draft.data.language,
            type: draft.data.type,
            isCurrent: draft.data.isCurrent,
            validFrom: draft.data.validFrom,
            validTo: draft.data.validTo,
            meaningOrOrigin: draft.data.meaningOrOrigin,
            sourceId: toBigInt(draft.data.sourceId),
            updatedAt: context.occurredAt,
          },
        });
        this.assertUpdated(changed.count);
        return this.requireRecord(tx, draft.kind, id);
      }
      case 'population': {
        const changed = await tx.populationRecord.updateMany({
          where: commonWhere,
          data: {
            villageId: BigInt(draft.data.villageId),
            value: draft.data.value,
            referenceDate: toDate(draft.data.referenceDate),
            datePrecision: draft.data.datePrecision,
            sourceId: BigInt(draft.data.sourceId),
            isConflict,
            updatedAt: context.occurredAt,
          },
        });
        this.assertUpdated(changed.count);
        return this.requireRecord(tx, draft.kind, id);
      }
      case 'historicalEvent': {
        const changed = await tx.historicalEvent.updateMany({
          where: commonWhere,
          data: {
            villageId: BigInt(draft.data.villageId),
            title: draft.data.title,
            description: draft.data.description,
            eventDate: toDate(draft.data.eventDate),
            datePrecision: draft.data.datePrecision,
            sourceId: BigInt(draft.data.sourceId),
            updatedAt: context.occurredAt,
          },
        });
        this.assertUpdated(changed.count);
        return this.requireRecord(tx, draft.kind, id);
      }
    }
  }

  private async updateReviewStatus(
    tx: Prisma.TransactionClient,
    before: SubmissionRecord,
    command: ReviewSubmissionCommand,
  ): Promise<SubmissionRecord> {
    const common = {
      status: command.status,
      reviewedBy: BigInt(command.actorId),
      reviewedAt: command.reviewedAt,
      reviewNote: command.note,
      updatedAt: command.reviewedAt,
    };
    let changed: { count: number };
    if (before.kind === 'village') {
      changed = await tx.village.updateMany({
        where: { id: BigInt(before.id), status: command.expectedStatus, deletedAt: null },
        data: common,
      });
    } else if (before.kind === 'villageName') {
      changed = await tx.villageName.updateMany({
        where: { id: BigInt(before.id), status: command.expectedStatus, deletedAt: null },
        data: common,
      });
    } else if (before.kind === 'population') {
      changed = await tx.populationRecord.updateMany({
        where: { id: BigInt(before.id), status: command.expectedStatus, deletedAt: null },
        data: {
          ...common,
          ...(command.status === 'disputed' && { isConflict: true }),
        },
      });
    } else {
      changed = await tx.historicalEvent.updateMany({
        where: { id: BigInt(before.id), status: command.expectedStatus, deletedAt: null },
        data: common,
      });
    }
    this.assertUpdated(changed.count);
    return this.requireRecord(tx, before.kind, before.id);
  }

  private async markSuperseded(
    tx: Prisma.TransactionClient,
    kind: SubmissionKind,
    previous: SubmissionRecord,
    command: ReviewSubmissionCommand,
  ): Promise<SubmissionRecord> {
    const data = {
      status: 'superseded',
      reviewedBy: BigInt(command.actorId),
      reviewedAt: command.reviewedAt,
      reviewNote: command.note,
      updatedAt: command.reviewedAt,
    };
    let changed: { count: number };
    if (kind === 'village') {
      changed = await tx.village.updateMany({
        where: { id: BigInt(previous.id), status: 'verified', deletedAt: null },
        data,
      });
    } else if (kind === 'villageName') {
      changed = await tx.villageName.updateMany({
        where: { id: BigInt(previous.id), status: 'verified', deletedAt: null },
        data,
      });
    } else if (kind === 'population') {
      changed = await tx.populationRecord.updateMany({
        where: { id: BigInt(previous.id), status: 'verified', deletedAt: null },
        data,
      });
    } else {
      changed = await tx.historicalEvent.updateMany({
        where: { id: BigInt(previous.id), status: 'verified', deletedAt: null },
        data,
      });
    }
    this.assertUpdated(changed.count);
    return this.requireRecord(tx, kind, previous.id);
  }

  private async updateDeletedState(
    tx: Prisma.TransactionClient,
    before: SubmissionRecord,
    deletedAt: Date | null,
    context: MutationContext,
  ): Promise<SubmissionRecord> {
    const commonWhere = {
      id: BigInt(before.id),
      status: before.status,
      deletedAt: before.deletedAt ? new Date(before.deletedAt) : null,
    };
    const data = { deletedAt, updatedAt: context.occurredAt };
    let changed: { count: number };
    if (before.kind === 'village') {
      changed = await tx.village.updateMany({ where: commonWhere, data });
    } else if (before.kind === 'villageName') {
      changed = await tx.villageName.updateMany({ where: commonWhere, data });
    } else if (before.kind === 'population') {
      changed = await tx.populationRecord.updateMany({ where: commonWhere, data });
    } else {
      changed = await tx.historicalEvent.updateMany({ where: commonWhere, data });
    }
    this.assertUpdated(changed.count);
    return this.requireRecord(tx, before.kind, before.id);
  }

  private async findRecord(
    client: DbClient,
    kind: SubmissionKind,
    id: string,
  ): Promise<SubmissionRecord | null> {
    const key = BigInt(id);
    switch (kind) {
      case 'village': {
        const row = await client.village.findUnique({ where: { id: key } });
        return row ? this.toVillageRecord(row) : null;
      }
      case 'villageName': {
        const row = await client.villageName.findUnique({ where: { id: key } });
        return row ? this.toVillageNameRecord(row) : null;
      }
      case 'population': {
        const row = await client.populationRecord.findUnique({ where: { id: key } });
        return row ? this.toPopulationRecord(row) : null;
      }
      case 'historicalEvent': {
        const row = await client.historicalEvent.findUnique({ where: { id: key } });
        return row ? this.toHistoricalEventRecord(row) : null;
      }
    }
  }

  private async requireRecord(
    client: DbClient,
    kind: SubmissionKind,
    id: string,
  ): Promise<SubmissionRecord> {
    const record = await this.findRecord(client, kind, id);
    if (!record) throw new NotFoundError('Submission not found');
    return record;
  }

  private async writeAudit(
    tx: Prisma.TransactionClient,
    kind: SubmissionKind,
    id: string,
    action: string,
    actorId: string,
    context: MutationContext,
    oldRecord: SubmissionRecord | null,
    newRecord: SubmissionRecord,
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        actorId: BigInt(actorId),
        requestId: context.requestId,
        entityType: kind,
        entityId: BigInt(id),
        action,
        occurredAt: context.occurredAt,
        oldValue: oldRecord ? auditSnapshot(oldRecord) : Prisma.JsonNull,
        newValue: auditSnapshot(newRecord),
      },
    });
  }

  private toVillageRecord(row: Prisma.VillageGetPayload<object>): SubmissionRecord {
    const common = this.common(row, 'village');
    return {
      ...common,
      data: {
        slug: row.slug,
        governorateId: row.governorateId.toString(),
        municipality: row.municipality,
        overview: row.overview,
        elevationM: row.elevationM === null ? null : Number(row.elevationM),
        areaKm2: row.areaKm2 === null ? null : Number(row.areaKm2),
      },
    };
  }

  private toVillageNameRecord(row: Prisma.VillageNameGetPayload<object>): SubmissionRecord {
    const common = this.common(row, 'villageName');
    return {
      ...common,
      data: {
        villageId: row.villageId.toString(),
        value: row.value,
        valueNormalized: row.valueNormalized,
        language: row.language,
        type: row.type,
        isCurrent: row.isCurrent,
        validFrom: row.validFrom,
        validTo: row.validTo,
        meaningOrOrigin: row.meaningOrOrigin,
      },
    };
  }

  private toPopulationRecord(
    row: Prisma.PopulationRecordGetPayload<object>,
  ): SubmissionRecord {
    const common = this.common(row, 'population');
    return {
      ...common,
      isConflict: row.isConflict,
      data: {
        villageId: row.villageId.toString(),
        value: row.value,
        referenceDate: dateOnly(row.referenceDate),
        datePrecision: row.datePrecision,
      },
    };
  }

  private toHistoricalEventRecord(
    row: Prisma.HistoricalEventGetPayload<object>,
  ): SubmissionRecord {
    const common = this.common(row, 'historicalEvent');
    return {
      ...common,
      data: {
        villageId: row.villageId.toString(),
        title: row.title,
        description: row.description,
        eventDate: dateOnly(row.eventDate),
        datePrecision: row.datePrecision,
      },
    };
  }

  private common(row: CommonRow, kind: SubmissionKind) {
    return {
      id: row.id.toString(),
      kind,
      status: toReviewStatus(row.status),
      createdBy: row.createdBy.toString(),
      sourceId: row.sourceId?.toString() ?? null,
      supersedesId: row.supersedesId?.toString() ?? null,
      reviewedBy: row.reviewedBy?.toString() ?? null,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      reviewNote: row.reviewNote,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
      isConflict: false,
    };
  }

  private assertUpdated(count: number): void {
    if (count !== 1) {
      throw new ConflictError('Submission changed concurrently; reload and try again');
    }
  }
}

function toReviewStatus(status: string): SubmissionRecord['status'] {
  switch (status) {
    case 'proposed':
    case 'verified':
    case 'disputed':
    case 'rejected':
    case 'superseded':
      return status;
    default:
      throw new Error(`Unknown review status in database: ${status}`);
  }
}

function toBigInt(value: string | null): bigint | null {
  return value === null ? null : BigInt(value);
}

function toDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function auditSnapshot(record: SubmissionRecord): Prisma.InputJsonObject {
  return {
    id: record.id,
    kind: record.kind,
    status: record.status,
    createdBy: record.createdBy,
    sourceId: record.sourceId,
    supersedesId: record.supersedesId,
    reviewedBy: record.reviewedBy,
    reviewedAt: record.reviewedAt,
    reviewNote: record.reviewNote,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    deletedAt: record.deletedAt,
    isConflict: record.isConflict,
    data: record.data,
  };
}

function isPrismaError(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}
