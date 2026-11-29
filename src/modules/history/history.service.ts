import { NotFoundError } from '../../shared/errors/app-error';
import type { HistoryRepository } from './history.repository';
import type { HistoryListQuery } from './history.schemas';

export class HistoryService {
  constructor(private readonly repository: HistoryRepository) {}

  async listForVillage(slug: string, query: HistoryListQuery) {
    const villageId = await this.repository.findVerifiedVillageIdBySlug(slug);
    if (!villageId) throw new NotFoundError('Village not found');

    const result = await this.repository.findTimelinePage({
      villageId,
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
