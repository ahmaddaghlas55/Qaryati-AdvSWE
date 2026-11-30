import { z } from 'zod';

export const geocodingParamsSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
});

export const geocodingBodySchema = z.object({
  countryCode: z.literal('PS').optional(),
  limit: z.number().int().min(1).max(10).default(5),
});
