import { z } from 'zod';

const idSchema = z.string()
  .regex(/^[1-9]\d{0,18}$/)
  .refine((id) => id.length < 19 || id <= '9223372036854775807');

export const auditListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  entityType: z.string().trim().min(1).max(100).optional(),
  entityId: idSchema.optional(),
  actorId: idSchema.optional(),
  from: z.iso.datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  to: z.iso.datetime({ offset: true }).transform((value) => new Date(value)).optional(),
}).refine(
  (query) => query.from === undefined || query.to === undefined || query.from <= query.to,
  { message: 'from must not be after to', path: ['from'] },
);

export type AuditListQuery = z.infer<typeof auditListQuerySchema>;
