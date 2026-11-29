import { Prisma, PrismaClient } from '@prisma/client';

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
    return this.unitOfWork.run(async (tx) => {
      const before = await this.findAuditSnapshot(tx, table, args.id);
      if (
        !before
        || before.status !== args.expectedStatus
        || before.deletedAt !== null
      ) {
        return { status: 'conflict' };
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
      if (!record) return { status: 'conflict' };

      if (args.decision === 'verified' && before.supersedesId) {
        const supersededBefore = await this.findAuditSnapshot(
          tx,
          table,
          before.supersedesId,
        );
        if (
          !supersededBefore
          || supersededBefore.status !== 'verified'
          || supersededBefore.deletedAt !== null
        ) {
          throw new ConflictError('The fact being replaced is no longer verified');
        }

        const updated = await tx.$executeRaw`
            UPDATE ${table}
            SET status = 'superseded'
            WHERE id = ${BigInt(before.supersedesId)}
              AND status = 'verified'
              AND deleted_at IS NULL
          `;
        if (updated !== 1) {
          throw new ConflictError('The fact being replaced is no longer verified');
        }

        await this.writeAudit(
          tx,
          args,
          before.supersedesId,
          'submission.superseded',
          supersededBefore,
          { ...supersededBefore, status: 'superseded' },
        );
      }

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
  }

  private async findAuditSnapshot(
    tx: Prisma.TransactionClient,
    table: Prisma.Sql,
    id: string,
  ): Promise<ReviewAuditSnapshot | null> {
    const [snapshot] = await tx.$queryRaw<ReviewAuditSnapshot[]>`
      SELECT id::text AS "id",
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
