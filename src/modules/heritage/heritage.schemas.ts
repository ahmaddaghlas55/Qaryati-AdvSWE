import { z } from 'zod';

import { villageSlug } from '../../shared/validation/village-slug';

export const heritageParamsSchema = z.object({
  slug: villageSlug,
});

export const heritageListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type HeritageListQuery = z.infer<typeof heritageListQuerySchema>;
