import { randomBytes } from 'node:crypto';
import {
  DuplicateCodeError,
  DuplicateEmailError,
  type AuditEntry,
  type MembershipRecord,
  type OrganizationRecord,
  type OneTimeTokenKind,
  type OneTimeTokenRecord,
  type Repositories,
  type SessionRecord,
  type UserRecord,
  type SdgRecord,
  type SdgTargetRecord,
  type ProjectRecord,
  type SdgIndicatorRecord,
  type EvidenceRecord,
  type ReviewNoteRecord,
} from '../data/repositories';
import { MemoryReportRepository } from './memory-report-repository';
import { MemoryCertificateRepository } from './memory-certificate-repository';
import { MemoryContentRepository } from './memory-content-repository';

/** In-memory repositories for tests. They mimic the atomic behaviour the real adapters must have. */
export interface MemoryRepositories extends Repositories {
  data: {
    users: UserRecord[];
    sessions: SessionRecord[];
    tokens: Record<OneTimeTokenKind, OneTimeTokenRecord[]>;
    attempts: { email: string; success: boolean; at: Date }[];
    audit: AuditEntry[];
    orgs: OrganizationRecord[];
    members: MembershipRecord[];
    sdgs: SdgRecord[];
    sdgTargets: SdgTargetRecord[];
    sdgIndicators: SdgIndicatorRecord[];
    projects: ProjectRecord[];
    evidence: EvidenceRecord[];
    reviewNotes: ReviewNoteRecord[];
  };
}

/** 24 hex characters, like a MongoDB ObjectId, so id validation behaves as in production. */
const newId = () => randomBytes(12).toString('hex');

export function createMemoryRepositories(): MemoryRepositories {
  const data: MemoryRepositories['data'] = {
    users: [],
    sessions: [],
    tokens: { email_verification: [], password_reset: [] },
    attempts: [],
    audit: [],
    orgs: [],
    members: [],
    sdgs: [],
    sdgTargets: [],
    sdgIndicators: [],
    projects: [],
    evidence: [],
    reviewNotes: [],
  };
  const user = (id: string) => data.users.find((u) => u.id === id);
  const copy = (u: UserRecord): UserRecord => ({ ...u, roles: [...u.roles] });
  const auditTimes = new WeakMap<AuditEntry, Date>();

  return {
    data,
    users: {
      async list({ search, skip, limit }) {
        const q = search?.toLowerCase();
        const all = data.users
          .filter(
            (u) =>
              !q || u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q),
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return {
          total: all.length,
          items: all.slice(skip, skip + limit).map((u) => ({
            id: u.id,
            email: u.email,
            displayName: u.displayName,
            roles: [...u.roles],
            status: u.status,
            emailVerifiedAt: u.emailVerifiedAt,
            createdAt: u.createdAt,
          })),
        };
      },
      async findByEmail(email) {
        const found = data.users.find((u) => u.email === email);
        return found ? copy(found) : null;
      },
      async findById(id) {
        const found = user(id);
        return found ? copy(found) : null;
      },
      async create(input) {
        if (data.users.some((u) => u.email === input.email)) throw new DuplicateEmailError();
        const record: UserRecord = {
          id: newId(),
          ...input,
          status: 'active',
          emailVerifiedAt: null,
          createdAt: new Date(),
        };
        data.users.push(record);
        return copy(record);
      },
      async setEmailVerified(id, at) {
        const u = user(id);
        if (u) u.emailVerifiedAt = at;
      },
      async setPasswordHash(id, passwordHash) {
        const u = user(id);
        if (u) u.passwordHash = passwordHash;
      },
      async setDisplayName(id, displayName) {
        const u = user(id);
        if (u) u.displayName = displayName;
      },
      async setRoles(id, roles) {
        const u = user(id);
        if (u) u.roles = roles;
      },
    },
    sessions: {
      async create(input) {
        const record: SessionRecord = { id: newId(), revokedAt: null, ...input };
        data.sessions.push(record);
        return record;
      },
      async findByTokenHash(tokenHash) {
        return data.sessions.find((s) => s.tokenHash === tokenHash) ?? null;
      },
      async touch(id, lastSeenAt, idleExpiresAt) {
        const s = data.sessions.find((x) => x.id === id);
        if (s) Object.assign(s, { lastSeenAt, idleExpiresAt });
      },
      async revoke(id, at) {
        const s = data.sessions.find((x) => x.id === id);
        if (s && !s.revokedAt) s.revokedAt = at;
      },
      async revokeAllForUser(userId, at, exceptId) {
        const active = data.sessions.filter(
          (s) => s.userId === userId && !s.revokedAt && s.id !== exceptId,
        );
        active.forEach((s) => (s.revokedAt = at));
        return active.length;
      },
    },
    tokens: {
      async create(kind, input) {
        data.tokens[kind].push({ id: newId(), usedAt: null, ...input });
      },
      async consume(kind, tokenHash, now) {
        const t = data.tokens[kind].find(
          (x) => x.tokenHash === tokenHash && !x.usedAt && x.expiresAt > now,
        );
        if (!t) return null;
        t.usedAt = now;
        return { ...t };
      },
      async invalidateAllForUser(kind, userId, now) {
        data.tokens[kind]
          .filter((t) => t.userId === userId && !t.usedAt)
          .forEach((t) => (t.usedAt = now));
      },
    },
    loginAttempts: {
      async record({ email, success, at }) {
        data.attempts.push({ email, success, at });
      },
      async countFailedSince(email, since) {
        return data.attempts.filter((a) => a.email === email && !a.success && a.at >= since).length;
      },
      async clearFailed(email) {
        data.attempts = data.attempts.filter((a) => !(a.email === email && !a.success));
      },
    },
    audit: {
      async list({ action, outcome, from, to, skip, limit }) {
        const at = (e: AuditEntry) => auditTimes.get(e) ?? new Date(0);
        const all = data.audit
          .filter(
            (e) =>
              (!action || e.action === action) &&
              (!outcome || e.outcome === outcome) &&
              (!from || at(e) >= from) &&
              (!to || at(e) <= to),
          )
          .sort((a, b) => at(b).getTime() - at(a).getTime());
        return {
          total: all.length,
          items: all.slice(skip, skip + limit).map((e) => ({
            id: String(data.audit.indexOf(e)),
            action: e.action,
            outcome: e.outcome,
            actorId: e.actorId ?? null,
            resourceType: e.resourceType ?? null,
            resourceId: e.resourceId ?? null,
            requestId: e.requestId ?? null,
            ipAddress: e.ipAddress ?? null,
            metadata: e.metadata ?? null,
            createdAt: at(e),
          })),
        };
      },
      async insert(entry) {
        data.audit.push(entry);
        auditTimes.set(entry, new Date());
      },
    },
    organizations: {
      async create(input) {
        const record: OrganizationRecord = {
          id: newId(),
          name: input.name,
          slug: input.slug,
          createdAt: new Date(),
        };
        data.orgs.push(record);
        return record;
      },
      async rename(id, name) {
        const o = data.orgs.find((x) => x.id === id);
        if (o) o.name = name;
      },
      async remove(id) {
        data.orgs = data.orgs.filter((o) => o.id !== id);
        data.members = data.members.filter((m) => m.organizationId !== id);
      },
      async addMember(organizationId, userId, role) {
        if (data.members.some((m) => m.organizationId === organizationId && m.userId === userId)) {
          throw new Error('Already a member');
        }
        data.members.push({ organizationId, userId, role });
      },
      async findById(id) {
        return data.orgs.find((o) => o.id === id) ?? null;
      },
      async findMembership(organizationId, userId) {
        return (
          data.members.find((m) => m.organizationId === organizationId && m.userId === userId) ??
          null
        );
      },
      async listForUser(userId) {
        return data.members
          .filter((m) => m.userId === userId)
          .flatMap((m) => {
            const organization = data.orgs.find((o) => o.id === m.organizationId);
            return organization ? [{ organization, role: m.role }] : [];
          });
      },
      async listMembers(organizationId) {
        return data.members
          .filter((m) => m.organizationId === organizationId)
          .map((m) => ({
            userId: m.userId,
            displayName: user(m.userId)?.displayName ?? 'Unknown',
            role: m.role,
          }));
      },
    },
    sdgs: {
      async listSDGs() {
        return [...data.sdgs].sort((a, b) => a.number - b.number);
      },
      async findSDGByNumber(number) {
        return data.sdgs.find((sdg) => sdg.number === number) ?? null;
      },
      async listTargetsBySdgId(sdgId) {
        return data.sdgTargets
          .filter((target) => target.sdgId === sdgId)
          .sort((a, b) => a.code.localeCompare(b.code));
      },
      async findTargetsByIds(ids) {
        return data.sdgTargets.filter((target) => ids.includes(target.id));
      },
      async findIndicatorsByIds(ids) {
        return data.sdgIndicators.filter((indicator) => ids.includes(indicator.id));
      },
      async listIndicatorsBySdgId(sdgId) {
        return data.sdgIndicators
          .filter((indicator) => indicator.sdgId === sdgId)
          .sort((a, b) => a.code.localeCompare(b.code));
      },
    },
    projects: {
      async create(input) {
        const now = new Date();
        const record: ProjectRecord = {
          id: newId(),
          status: 'DRAFT',
          code: null,
          targetIds: [],
          indicatorIds: [],
          submittedAt: null,
          reviewerId: null,
          createdAt: now,
          updatedAt: now,
          ...input,
        };
        data.projects.push(record);
        return { ...record };
      },
      async listByOwner(ownerId) {
        return data.projects
          .filter((p) => p.ownerId === ownerId)
          .reverse()
          .map((p) => ({ ...p }));
      },
      async findById(id) {
        const found = data.projects.find((p) => p.id === id);
        return found ? { ...found } : null;
      },
      async update(id, input) {
        const found = data.projects.find((p) => p.id === id);
        if (!found) return null;
        Object.assign(found, input, { updatedAt: new Date() });
        return { ...found };
      },
      async softDelete(id) {
        data.projects = data.projects.filter((p) => p.id !== id);
      },
      async setAlignment(id, targetIds, indicatorIds) {
        const found = data.projects.find((p) => p.id === id);
        if (!found) return null;
        Object.assign(found, {
          targetIds: [...targetIds],
          indicatorIds: [...indicatorIds],
          updatedAt: new Date(),
        });
        return { ...found };
      },
      async assignCode(id, code) {
        const found = data.projects.find((p) => p.id === id);
        if (!found || found.code) return null;
        if (data.projects.some((p) => p.code === code)) throw new DuplicateCodeError();
        found.code = code;
        found.updatedAt = new Date();
        return { ...found };
      },
      async transition(id, from, to, submittedAt) {
        const found = data.projects.find((p) => p.id === id && p.status === from);
        if (!found) return null;
        Object.assign(found, { status: to, submittedAt, updatedAt: new Date() });
        return { ...found };
      },
      async listByStatus(statuses) {
        return data.projects
          .filter((p) => statuses.includes(p.status))
          .sort((a, b) => (a.submittedAt?.getTime() ?? 0) - (b.submittedAt?.getTime() ?? 0))
          .map((p) => ({ ...p }));
      },
      async transitionReview(id, from, to, reviewerId) {
        const found = data.projects.find((p) => p.id === id && p.status === from);
        if (!found) return null;
        Object.assign(found, { status: to, reviewerId, updatedAt: new Date() });
        return { ...found };
      },
    },
    evidence: {
      async create(input) {
        const record: EvidenceRecord = { id: newId(), createdAt: new Date(), ...input };
        data.evidence.push(record);
        return { ...record };
      },
      async listByProject(projectId) {
        return data.evidence
          .filter((e) => e.projectId === projectId)
          .reverse()
          .map((e) => ({ ...e }));
      },
      async findById(id) {
        const found = data.evidence.find((e) => e.id === id);
        return found ? { ...found } : null;
      },
      async softDelete(id) {
        data.evidence = data.evidence.filter((e) => e.id !== id);
      },
      async setIndicator(id, indicatorId) {
        const found = data.evidence.find((e) => e.id === id);
        if (!found) return null;
        found.indicatorId = indicatorId;
        return { ...found };
      },
      async unlinkExcept(projectId, keepIndicatorIds) {
        for (const item of data.evidence) {
          if (
            item.projectId === projectId &&
            item.indicatorId &&
            !keepIndicatorIds.includes(item.indicatorId)
          ) {
            item.indicatorId = null;
          }
        }
      },
    },
    reports: new MemoryReportRepository(),
    certificates: new MemoryCertificateRepository(),
    content: new MemoryContentRepository(),
    reviewNotes: {
      async create(input) {
        const record: ReviewNoteRecord = { id: newId(), createdAt: new Date(), ...input };
        data.reviewNotes.push(record);
        return { ...record };
      },
      async listByProject(projectId) {
        return data.reviewNotes.filter((n) => n.projectId === projectId).map((n) => ({ ...n }));
      },
    },
  };
}
