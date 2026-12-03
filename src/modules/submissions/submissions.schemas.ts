import { z } from 'zod';

import { villageSlug } from '../../shared/validation/village-slug';

const positiveId = z.string().regex(/^[1-9]\d{0,18}$/)
  .refine((value) => value.length < 19 || value <= '9223372036854775807', 'ID is outside the PostgreSQL bigint range');
const optionalId = positiveId.nullable().optional();
const optionalText = (max: number) =>
  z.string().trim().max(max).nullable().optional();
const slug = z.string().trim().pipe(villageSlug);
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parts = value.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year > 0
    && date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}, 'Expected a valid YYYY-MM-DD date');
const datePrecision = z.enum(['year', 'month', 'day', 'decade', 'century']).default('year');

export const villageSubmissionSchema = z.object({
  slug,
  governorateId: positiveId,
  municipality: optionalText(200),
  overview: optionalText(10000),
  elevationM: z.number().finite().nullable().optional(),
  areaKm2: z.number().finite().positive().nullable().optional(),
  sourceId: optionalId,
  supersedesId: optionalId,
});

export const villageSlugSchema = slug;

export const villageNameSubmissionBodySchema = z.object({
  value: z.string().trim().min(1).max(300),
  valueNormalized: z.string().trim().max(300).nullable().optional(),
  language: z.enum(['ar', 'en']),
  type: z.enum(['official', 'alternative', 'transliteration', 'former', 'historical']),
  isCurrent: z.boolean().default(false),
  validFrom: optionalText(100),
  validTo: optionalText(100),
  meaningOrOrigin: optionalText(5000),
  sourceId: optionalId,
  supersedesId: optionalId,
});

export const villageNameSubmissionSchema = villageNameSubmissionBodySchema.extend({
  villageId: positiveId,
});

export const populationSubmissionSchema = z.object({
  villageId: positiveId,
  value: z.number().int().min(0),
  referenceDate: dateOnly,
  datePrecision,
  sourceId: positiveId,
  supersedesId: optionalId,
});

export const populationSubmissionBodySchema = populationSubmissionSchema.omit({
  villageId: true,
});

export const historicalEventSubmissionSchema = z.object({
  villageId: positiveId,
  title: z.string().trim().min(1).max(500),
  description: optionalText(10000),
  eventDate: dateOnly,
  datePrecision,
  sourceId: positiveId,
  supersedesId: optionalId,
});

export const historicalEventSubmissionBodySchema = historicalEventSubmissionSchema.omit({
  villageId: true,
});

export const submissionIdSchema = positiveId;
export const requestIdSchema = z.string().trim().min(1).max(200);

export const reviewNoteSchema = z.string().trim().max(5000);
