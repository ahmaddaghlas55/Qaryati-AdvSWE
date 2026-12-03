import { z } from 'zod';

import { villageSlug } from '../../shared/validation/village-slug';

export const historyParamsSchema = z.object({
  slug: villageSlug,
});

export const historyListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type HistoryListQuery = z.infer<typeof historyListQuerySchema>;
