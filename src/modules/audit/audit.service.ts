import type { AuditRepository } from './audit.repository';
import type { AuditListQuery } from './audit.schemas';

export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  async list(query: AuditListQuery) {
    const result = await this.repository.findPage({
      entityType: query.entityType,
      entityId: query.entityId,
      actorId: query.actorId,
      from: query.from,
      to: query.to,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });

    return {
      data: result.items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems: result.totalItems,
        totalPages: Math.ceil(result.totalItems / query.pageSize),
      },
    };
  }
}
