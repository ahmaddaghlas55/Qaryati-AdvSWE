import { z } from 'zod';

const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);

export const populationParamsSchema = z.object({
  slug: slugSchema,
});

export const populationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const reportDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const populationReportQuerySchema = z.object({
  from: reportDate,
  to: reportDate,
}).refine((value) => value.from <= value.to, {
  message: 'from must be before or equal to to',
  path: ['from'],
});

export type PopulationReportQuery = z.infer<typeof populationReportQuerySchema>;

export type PopulationListQuery = z.infer<typeof populationListQuerySchema>;
