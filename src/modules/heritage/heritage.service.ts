import { NotFoundError } from '../../shared/errors/app-error';
import type { HeritageRepository } from './heritage.repository';
import type { HeritageListQuery } from './heritage.schemas';

export class HeritageService {
  constructor(private readonly repository: HeritageRepository) {}

  async listLandmarks(slug: string, query: HeritageListQuery) {
    const villageId = await this.repository.findVerifiedVillageIdBySlug(slug);
    if (!villageId) throw new NotFoundError('Village not found');

    const result = await this.repository.findLandmarksPage({
      villageId,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return this.toPage(result, query);
  }

  async listCulturalItems(slug: string, query: HeritageListQuery) {
    const villageId = await this.repository.findVerifiedVillageIdBySlug(slug);
    if (!villageId) throw new NotFoundError('Village not found');

    const result = await this.repository.findCulturalItemsPage({
      villageId,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return this.toPage(result, query);
  }

  private toPage<T>(
    result: { items: T[]; totalItems: number },
    query: HeritageListQuery,
  ) {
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
