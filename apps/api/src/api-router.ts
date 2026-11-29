import { Router } from 'express';
import type { ApiEnv } from '@impactalign/config';
import { createAuthRouter } from './auth/auth.router';
import { authenticate, csrfGuard, originGuard, requireJson } from './auth/middleware';
import { createRateLimiter } from './common/rate-limit';
import { createOrganizationsRouter } from './organizations/organizations.router';
import { createUsersRouter } from './users/users.router';
import type { Services } from './services';
import { createSdgsRouter } from './sdgs/sdgs.router';
import { createProjectsRouter } from './projects/projects.router';
import { createEvidenceRouter } from './evidence/evidence.router';
import { createAssessmentsRouter, createFeedbackRouter } from './assessments/assessments.router';
import { createReportsRouter } from './reports/reports.router';
import { createCertificatesRouter } from './certificates/certificates.router';
import { createVerifyRouter } from './certificates/verify.router';
import { createAdminContentRouter, createContentRouter } from './content/content.router';
import { createAdminRouter } from './admin/admin.router';

/** Everything under /api/v1. Order matters: origin → JSON → session → CSRF → routes. */
export function createApiRouter(env: ApiEnv, services: Services): Router {
  const router = Router();
  const allowedOrigins = new Set(env.API_CORS_ORIGINS.map((origin) => new URL(origin).origin));
  const authLimiter = createRateLimiter({ windowMs: 15 * 60_000, limit: env.AUTH_RATE_LIMIT_MAX });

  router.use(originGuard(allowedOrigins));
  router.use(requireJson);
  router.use(authenticate(services.auth, services.cookie));
  router.use(csrfGuard);

  router.use(
    '/auth',
    createAuthRouter({ auth: services.auth, cookie: services.cookie, limiter: authLimiter }),
  );
  router.use('/users', createUsersRouter(services.users));
  router.use('/organizations', createOrganizationsRouter(services.organizations));
  router.use('/sdgs', createSdgsRouter(services.sdgs));
  router.use('/projects', createProjectsRouter(services.projects));
  router.use('/projects', createEvidenceRouter(services.evidence));
  router.use('/projects', createFeedbackRouter(services.assessments));
  router.use('/assessments', createAssessmentsRouter(services.assessments));
  router.use('/reports', createReportsRouter(services.reports));
  router.use('/certificates', createCertificatesRouter(services.certificates));
  router.use('/verify', createVerifyRouter(services.certificates));
  router.use('/content', createContentRouter(services.content));
  router.use('/admin/content', createAdminContentRouter(services.content));
  router.use('/admin', createAdminRouter(services.admin));

  return router;
}
