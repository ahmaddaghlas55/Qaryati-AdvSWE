import { NotFoundError } from '../../shared/errors/app-error';
import type { PopulationRepository } from './population.repository';
import type { PopulationListQuery } from './population.schemas';
import type { PopulationReportQuery } from './population.schemas';

export class PopulationService {
  constructor(private readonly repository: PopulationRepository) {}

  async listForVillage(slug: string, query: PopulationListQuery) {
    const villageId = await this.repository.findVerifiedVillageIdBySlug(slug);
    if (!villageId) throw new NotFoundError('Village not found');

    const result = await this.repository.findPage({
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

  async reportForVillage(slug: string, query: PopulationReportQuery) {
    const villageId = await this.repository.findVerifiedVillageIdBySlug(slug);
    if (!villageId) throw new NotFoundError('Village not found');
    return this.repository.findReport({
      villageId,
      from: query.from,
      to: query.to,
    });
  }
}
