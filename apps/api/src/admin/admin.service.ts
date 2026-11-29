import type { AdminUsersPageDto, AuditEvent, AuditPageDto } from '@impactalign/types';
import type { Repositories } from '../data/repositories';

export const USERS_PAGE_SIZE = 25;
export const AUDIT_PAGE_SIZE = 50;

/** Audit metadata can hold anything, so only these keys leave the API, and only simple values. */
const SAFE_METADATA_KEYS = new Set([
  'before',
  'after',
  'requested',
  'reason',
  'kind',
  'key',
  'status',
]);
const isSimple = (value: unknown): boolean =>
  value === null || ['string', 'number', 'boolean'].includes(typeof value);

function safeMetadata(metadata: Record<string, unknown> | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!metadata) return out;
  for (const [key, value] of Object.entries(metadata)) {
    if (!SAFE_METADATA_KEYS.has(key)) continue;
    if (isSimple(value) || (Array.isArray(value) && value.every(isSimple))) out[key] = value;
  }
  return out;
}

export class AdminService {
  constructor(private readonly deps: { repos: Repositories }) {}

  async listUsers(input: {
    search?: string | undefined;
    page: number;
  }): Promise<AdminUsersPageDto> {
    const { items, total } = await this.deps.repos.users.list({
      ...(input.search ? { search: input.search } : {}),
      skip: (input.page - 1) * USERS_PAGE_SIZE,
      limit: USERS_PAGE_SIZE,
    });
    return {
      total,
      page: input.page,
      pageSize: USERS_PAGE_SIZE,
      items: items.map((u) => ({
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        roles: u.roles,
        status: u.status,
        emailVerified: u.emailVerifiedAt !== null,
        createdAt: u.createdAt.toISOString(),
      })),
    };
  }

  async listAudit(input: {
    action?: AuditEvent | undefined;
    outcome?: 'success' | 'failure' | undefined;
    from?: Date | undefined;
    to?: Date | undefined;
    page: number;
  }): Promise<AuditPageDto> {
    const { items, total } = await this.deps.repos.audit.list({
      ...(input.action ? { action: input.action } : {}),
      ...(input.outcome ? { outcome: input.outcome } : {}),
      ...(input.from ? { from: input.from } : {}),
      ...(input.to ? { to: input.to } : {}),
      skip: (input.page - 1) * AUDIT_PAGE_SIZE,
      limit: AUDIT_PAGE_SIZE,
    });
    return {
      total,
      page: input.page,
      pageSize: AUDIT_PAGE_SIZE,
      items: items.map((e) => ({
        id: e.id,
        action: e.action,
        outcome: e.outcome,
        actorId: e.actorId,
        resourceType: e.resourceType,
        resourceId: e.resourceId,
        ipAddress: e.ipAddress,
        requestId: e.requestId,
        metadata: safeMetadata(e.metadata),
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }
}
