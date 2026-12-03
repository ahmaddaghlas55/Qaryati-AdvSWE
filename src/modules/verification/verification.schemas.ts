import { z } from 'zod';

export const REVIEW_RESOURCES = [
  'villages',
  'village-names',
  'village-locations',
  'geographic-relations',
  'population-records',
  'historical-events',
  'landmarks',
  'cultural-items',
  'economic-activities',
  'facilities',
] as const;

export type ReviewResource = (typeof REVIEW_RESOURCES)[number];
export type ReviewStatus = 'proposed' | 'verified' | 'disputed' | 'rejected' | 'superseded';
export type ReviewDecision = Extract<ReviewStatus, 'verified' | 'rejected' | 'disputed'>;

export const reviewParamsSchema = z.object({
  resource: z.enum(REVIEW_RESOURCES),
  id: z.string()
    .regex(/^[1-9]\d{0,18}$/)
    .refine((id) => id.length < 19 || id <= '9223372036854775807'),
});

export const reviewBodySchema = z.object({
  decision: z.enum(['verified', 'rejected', 'disputed']),
  note: z.string().max(2000).optional(),
});
