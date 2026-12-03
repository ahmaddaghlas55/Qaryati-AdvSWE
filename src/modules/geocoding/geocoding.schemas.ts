import { z } from 'zod';

import { villageSlug } from '../../shared/validation/village-slug';

export const geocodingParamsSchema = z.object({
  slug: villageSlug,
});

export const geocodingBodySchema = z.object({
  countryCode: z.literal('PS').optional(),
  limit: z.number().int().min(1).max(10).default(5),
});
