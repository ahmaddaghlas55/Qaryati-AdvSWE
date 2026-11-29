import { PrismaClient } from '@prisma/client';

import type { AuditLogEntry, AuditRepository, FindAuditPageArgs } from './audit.repository';

export class PrismaAuditRepository implements AuditRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findPage(
    args: FindAuditPageArgs,
  ): Promise<{ items: AuditLogEntry[]; totalItems: number }> {
    const where = {
      ...(args.entityType !== undefined && { entityType: args.entityType }),
      ...(args.entityId !== undefined && { entityId: BigInt(args.entityId) }),
      ...(args.actorId !== undefined && { actorId: BigInt(args.actorId) }),
      ...((args.from !== undefined || args.to !== undefined) && {
        occurredAt: {
          ...(args.from !== undefined && { gte: args.from }),
          ...(args.to !== undefined && { lte: args.to }),
        },
      }),
    };
    const [entries, totalItems] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        select: {
          id: true,
          occurredAt: true,
          actorId: true,
          requestId: true,
          entityType: true,
          entityId: true,
          action: true,
          oldValue: true,
          newValue: true,
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        skip: args.skip,
        take: args.take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: entries.map((entry) => ({
        id: entry.id.toString(),
        occurredAt: entry.occurredAt.toISOString(),
        actorId: entry.actorId?.toString() ?? null,
        requestId: entry.requestId,
        entityType: entry.entityType,
        entityId: entry.entityId.toString(),
        action: entry.action,
        oldValue: entry.oldValue,
        newValue: entry.newValue,
      })),
      totalItems,
    };
  }
}
