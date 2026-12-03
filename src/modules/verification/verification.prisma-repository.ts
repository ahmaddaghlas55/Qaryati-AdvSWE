import { Prisma, PrismaClient } from '@prisma/client';

import { assertVillageFactLineage } from '../../shared/db/village-lineage';
import { UnitOfWork } from '../../shared/db/unit-of-work';
import { ConflictError } from '../../shared/errors/app-error';
import type {
  ApplyReviewArgs,
  ReviewRecord,
  ReviewRepository,
  ReviewResult,
} from './verification.repository';
import { REVIEW_RESOURCES } from './verification.schemas';

interface ReviewAuditSnapshot {
  id: string;
  villageId: string | null;
  status: string;
  createdBy: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  supersedesId: string | null;
  deletedAt: string | null;
}

const tableNames = {
  villages: 'villages',
  'village-names': 'village_names',
  'village-locations': 'village_locations',
  'geographic-relations': 'geographic_relations',
  'population-records': 'population_records',
  'historical-events': 'historical_events',
  landmarks: 'landmarks',
  'cultural-items': 'cultural_items',
  'economic-activities': 'economic_activities',
  facilities: 'facilities',
} as const;

function tableIdentifier(resource: (typeof REVIEW_RESOURCES)[number]) {
  return Prisma.raw(`"${tableNames[resource]}"`);
}

export class PrismaReviewRepository implements ReviewRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly unitOfWork: UnitOfWork = new UnitOfWork(prisma),
  ) {}

  async findForReview(resource: ApplyReviewArgs['resource'], id: string): Promise<ReviewRecord | null> {
    const table = tableIdentifier(resource);
    const [record] = await this.prisma.$queryRaw<ReviewRecord[]>`
      SELECT id::text AS "id",
             created_by::text AS "createdBy",
             status,
             supersedes_id::text AS "supersedesId"
      FROM ${table}
      WHERE id = ${BigInt(id)} AND deleted_at IS NULL
    `;
    return record ?? null;
  }

  async applyReview(args: ApplyReviewArgs): Promise<
    | { status: 'updated'; record: ReviewResult }
    | { status: 'conflict' }
  > {
    const table = tableIdentifier(args.resource);
    try {
      return await this.unitOfWork.run(async (tx) => {
        const before = await this.findAuditSnapshot(tx, table, args.id, args.resource);
        if (
          !before
          || before.status !== args.expectedStatus
          || before.deletedAt !== null
        ) {
          return { status: 'conflict' };
        }

        // Partial unique indexes reserve the logical key for the current fact.
        // Release it inside the same transaction before publishing the replacement.
        if (args.decision === 'verified' && before.supersedesId) {
          await this.supersedePreviousFact(tx, table, args, before.supersedesId, before.villageId);
        }

        const [record] = await tx.$queryRaw<ReviewResult[]>`
          UPDATE ${table}
          SET status = ${args.decision},
              reviewed_by = ${BigInt(args.actorId)},
              reviewed_at = ${args.reviewedAt},
              review_note = ${args.note}
          WHERE id = ${BigInt(args.id)}
            AND status = ${args.expectedStatus}
            AND deleted_at IS NULL
          RETURNING id::text AS "id",
                    status,
                    reviewed_by::text AS "reviewedBy",
                    reviewed_at AS "reviewedAt",
                    review_note AS "reviewNote"
        `;
        if (!record) throw new ConflictError('Proposal changed while it was being reviewed');

        await this.writeAudit(
          tx,
          args,
          args.id,
          `submission.${args.decision}`,
          before,
          {
            ...before,
            status: args.decision,
            reviewedBy: args.actorId,
            reviewedAt: args.reviewedAt.toISOString(),
            reviewNote: args.note,
          },
        );

        return { status: 'updated', record };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError
        && error.code === 'P2010'
        && error.meta?.code === '23505'
      ) {
        throw new ConflictError('A verified fact already uses this key');
      }
      throw error;
    }
  }

  private async supersedePreviousFact(
    tx: Prisma.TransactionClient,
    table: Prisma.Sql,
    args: ApplyReviewArgs,
    previousId: string,
    villageId: string | null,
  ): Promise<void> {
    const previous = await this.findAuditSnapshot(tx, table, previousId, args.resource);
    if (previous?.villageId && villageId) {
      await assertVillageFactLineage(tx, villageId, previous.villageId);
    }
    if (previous?.status === 'superseded' && args.expectedStatus === 'disputed') {
      // A disputed fact can be re-verified after its own original promotion.
      const earlierVerification = await tx.auditLog.findFirst({
        where: { entityType: args.resource, entityId: BigInt(args.id), action: 'submission.verified' },
        select: { id: true },
      });
      if (earlierVerification) return;
    }
    if (!previous || previous.status !== 'verified' || previous.deletedAt !== null) {
      throw new ConflictError('The fact being replaced is no longer verified');
    }

    await tx.$executeRaw`
      UPDATE ${table} SET status = 'superseded' WHERE id = ${BigInt(previousId)}
    `;
    await this.writeAudit(
      tx, args, previousId, 'submission.superseded', previous,
      { ...previous, status: 'superseded' },
    );
  }

  private async findAuditSnapshot(
    tx: Prisma.TransactionClient,
    table: Prisma.Sql,
    id: string,
    resource: ApplyReviewArgs['resource'],
  ): Promise<ReviewAuditSnapshot | null> {
    const villageId = resource === 'villages' ? Prisma.sql`NULL::text` : Prisma.sql`village_id::text`;
    const [snapshot] = await tx.$queryRaw<ReviewAuditSnapshot[]>`
      SELECT id::text AS "id", ${villageId} AS "villageId",
             status,
             created_by::text AS "createdBy",
             reviewed_by::text AS "reviewedBy",
             reviewed_at::text AS "reviewedAt",
             review_note AS "reviewNote",
             supersedes_id::text AS "supersedesId",
             deleted_at::text AS "deletedAt"
      FROM ${table}
      WHERE id = ${BigInt(id)}
      FOR UPDATE
    `;
    return snapshot ?? null;
  }

  private async writeAudit(
    tx: Prisma.TransactionClient,
    args: ApplyReviewArgs,
    id: string,
    action: string,
    oldValue: ReviewAuditSnapshot,
    newValue: ReviewAuditSnapshot,
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        actorId: BigInt(args.actorId),
        requestId: args.requestId,
        entityType: args.resource,
        entityId: BigInt(id),
        action,
        occurredAt: args.reviewedAt,
        oldValue: this.auditValue(oldValue),
        newValue: this.auditValue(newValue),
      },
    });
  }

  private auditValue(snapshot: ReviewAuditSnapshot): Prisma.InputJsonObject {
    return {
      id: snapshot.id,
      status: snapshot.status,
      createdBy: snapshot.createdBy,
      reviewedBy: snapshot.reviewedBy,
      reviewedAt: snapshot.reviewedAt,
      reviewNote: snapshot.reviewNote,
      supersedesId: snapshot.supersedesId,
      deletedAt: snapshot.deletedAt,
    };
  }
}
