import { z } from 'zod';

import { villageSlug } from '../../shared/validation/village-slug';

export const populationParamsSchema = z.object({
  slug: villageSlug,
});

export const populationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const reportDate = z.iso.date();

export const populationReportQuerySchema = z.object({
  from: reportDate,
  to: reportDate,
}).refine((value) => value.from <= value.to, {
  message: 'from must be before or equal to to',
  path: ['from'],
});

export type PopulationReportQuery = z.infer<typeof populationReportQuerySchema>;

export type PopulationListQuery = z.infer<typeof populationListQuerySchema>;
