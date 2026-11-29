import { z } from 'zod';

const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);

export const heritageParamsSchema = z.object({
  slug: slugSchema,
});

export const heritageListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type HeritageListQuery = z.infer<typeof heritageListQuerySchema>;
