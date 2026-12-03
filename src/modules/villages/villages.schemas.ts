import { z } from 'zod';

import { villageSlug } from '../../shared/validation/village-slug';

export const villageListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  governorate: villageSlug.max(100).optional(),
  search: z.string().trim().min(1).max(200).optional(),
  sort: z.enum(['slug', 'updatedAt']).default('slug'),
  order: z.enum(['asc', 'desc']).default('asc'),
});

export const villageParamsSchema = z.object({
  slug: villageSlug,
});

export type VillageListQuery = z.infer<typeof villageListQuerySchema>;
export type VillageParams = z.infer<typeof villageParamsSchema>;
