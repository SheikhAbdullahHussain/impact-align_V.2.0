import { z } from 'zod';
import { AuditEvent } from '@impactalign/types';

const page = z.coerce.number().int().min(1).max(100_000).default(1);

export const adminUsersQuerySchema = z
  .object({ search: z.string().trim().max(100).optional(), page })
  .strict();

export const adminAuditQuerySchema = z
  .object({
    action: z.enum(Object.values(AuditEvent) as [AuditEvent, ...AuditEvent[]]).optional(),
    outcome: z.enum(['success', 'failure']).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    page,
  })
  .strict();
