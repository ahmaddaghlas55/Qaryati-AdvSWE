import { z } from 'zod';

export const sourceCreationSchema = z.object({
  title: z.string().trim().min(1).max(500),
  author: z.string().trim().max(300).nullable().optional(),
  publisher: z.string().trim().max(300).nullable().optional(),
  url: z.string().trim().url().max(2048).nullable().optional()
    .refine((value) => value == null || /^https?:\/\//i.test(value), {
      message: 'URL must use HTTP or HTTPS',
    }),
  publicationYear: z.number().int().positive().nullable().optional(),
  type: z.enum(['book', 'census', 'article', 'archive', 'website', 'oral_history']),
});
