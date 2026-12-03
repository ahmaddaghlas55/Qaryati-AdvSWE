import { z } from 'zod';

import { villageSlug } from '../../shared/validation/village-slug';

export const economyParamsSchema = z.object({
  slug: villageSlug,
});

export const economyListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type EconomyListQuery = z.infer<typeof economyListQuerySchema>;
