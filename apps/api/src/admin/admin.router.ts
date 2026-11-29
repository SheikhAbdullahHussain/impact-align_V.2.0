import { Router } from 'express';
import { Permission } from '@impactalign/types';
import { adminAuditQuerySchema, adminUsersQuerySchema } from '@impactalign/validation';
import { requirePermission } from '../auth/middleware';
import { HttpError } from '../common/http-error';
import type { AdminService } from './admin.service';

const badQuery = () => new HttpError(400, 'VALIDATION_ERROR', 'Invalid filter or page number.');

/** Mounted at /api/v1/admin: read-only user list and audit log for staff. */
export function createAdminRouter(admin: AdminService): Router {
  const router = Router();

  router.get('/users', requirePermission(Permission.USER_READ), async (req, res) => {
    const parsed = adminUsersQuerySchema.safeParse(req.query);
    if (!parsed.success) throw badQuery();
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await admin.listUsers(parsed.data));
  });

  router.get('/audit', requirePermission(Permission.AUDIT_READ), async (req, res) => {
    const parsed = adminAuditQuerySchema.safeParse(req.query);
    if (!parsed.success) throw badQuery();
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await admin.listAudit(parsed.data));
  });

  return router;
}
