import { NotFoundError } from '../../shared/errors/app-error';
import type { EconomyRepository } from './economy.repository';
import type { EconomyListQuery } from './economy.schemas';

export class EconomyService {
  constructor(private readonly repository: EconomyRepository) {}

  async listEconomicActivities(slug: string, query: EconomyListQuery) {
    const villageId = await this.repository.findVerifiedVillageIdBySlug(slug);
    if (!villageId) throw new NotFoundError('Village not found');

    const result = await this.repository.findEconomicActivitiesPage({
      villageId,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return this.toPage(result, query);
  }

  async listFacilities(slug: string, query: EconomyListQuery) {
    const villageId = await this.repository.findVerifiedVillageIdBySlug(slug);
    if (!villageId) throw new NotFoundError('Village not found');

    const result = await this.repository.findFacilitiesPage({
      villageId,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return this.toPage(result, query);
  }

  private toPage<T>(
    result: { items: T[]; totalItems: number },
    query: EconomyListQuery,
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
