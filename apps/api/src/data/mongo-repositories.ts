import { Types, trusted } from 'mongoose';
import type { ProjectStatus, SubmissionType } from '@impactalign/types';
import type { OrganizationRole, PlatformRole, ReviewNoteKind } from '@impactalign/types';
import {
  AuditLog,
  EmailVerification,
  LoginAttempt,
  Organization,
  OrganizationMember,
  PasswordResetToken,
  Project,
  Session,
  User,
  SDG,
  SDGTarget,
  SDGIndicator,
  Evidence,
  ReviewNote,
} from '@impactalign/database';
import {
  DuplicateCodeError,
  DuplicateEmailError,
  type OneTimeTokenKind,
  type MemberRecord,
  type OneTimeTokenRecord,
  type OrganizationRecord,
  type ProjectRecord,
  type Repositories,
  type SessionRecord,
  type UserRecord,
  type SdgRecord,
  type SdgTargetRecord,
  type SdgIndicatorRecord,
  type EvidenceRecord,
  type ReviewNoteRecord,
} from './repositories';
import { MongoReportRepository } from './mongo-report-repository';
import { MongoCertificateRepository } from './mongo-certificate-repository';
import { MongoContentRepository } from './mongo-content-repository';

/** Strict check: 24 hex chars that round-trip (rejects 12-character strings Mongoose would accept). */
const isId = (id: string): boolean =>
  Types.ObjectId.isValid(id) && new Types.ObjectId(id).toHexString() === id;
const optionalId = (id: string | null | undefined) =>
  id && isId(id) ? new Types.ObjectId(id) : null;

interface LeanAudit {
  _id: Types.ObjectId;
  action: string;
  outcome: string;
  actorId?: Types.ObjectId | null;
  resourceType?: string | null;
  resourceId?: string | null;
  requestId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: Date;
}

interface LeanUser {
  _id: Types.ObjectId;
  email: string;
  displayName: string;
  passwordHash: string;
  roles: string[];
  status: string;
  emailVerifiedAt?: Date | null;
  createdAt: Date;
}

interface LeanSession {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  csrfToken: string;
  lastSeenAt: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
  revokedAt?: Date | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

interface LeanOrganization {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  createdAt: Date;
}

interface LeanMember {
  organizationId: Types.ObjectId;
  userId: Types.ObjectId;
  role: string;
}

interface LeanToken {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date | null;
}

interface LeanSdg {
  _id: Types.ObjectId;
  number: number;
  code: string;
  title?: string | null;
  description?: string | null;
  officialUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

interface LeanSdgTarget {
  _id: Types.ObjectId;
  sdgId: Types.ObjectId;
  code: string;
  title?: string | null;
  description?: string | null;
  officialUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

interface LeanSdgIndicator {
  _id: Types.ObjectId;
  sdgId: Types.ObjectId;
  targetId?: Types.ObjectId | null;
  code: string;
  title?: string | null;
  description?: string | null;
  officialUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

interface LeanProject {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  title: string;
  summary?: string | null;
  sdgNumbers?: number[];
  createdAt: Date;
  updatedAt: Date;
  status: string;
  submittedAt?: Date | null;
  reviewerId?: Types.ObjectId | null;
  submissionType?: string;
  organizationId?: Types.ObjectId | null;
  code?: string | null;
  targetIds?: Types.ObjectId[];
  indicatorIds?: Types.ObjectId[];
}

const toProject = (d: LeanProject): ProjectRecord => ({
  id: d._id.toHexString(),
  ownerId: d.ownerId.toHexString(),
  title: d.title,
  summary: d.summary ?? '',
  sdgNumbers: d.sdgNumbers ?? [],
  status: d.status as ProjectStatus,
  reviewerId: d.reviewerId?.toHexString() ?? null,
  submissionType: (d.submissionType ?? 'PROJECT_PROPOSAL') as SubmissionType,
  organizationId: d.organizationId?.toHexString() ?? null,
  code: d.code ?? null,
  targetIds: (d.targetIds ?? []).map((value) => value.toHexString()),
  indicatorIds: (d.indicatorIds ?? []).map((value) => value.toHexString()),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
  submittedAt: d.submittedAt ?? null,
});

interface LeanEvidence {
  _id: Types.ObjectId;
  projectId: Types.ObjectId;
  ownerId: Types.ObjectId;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
  indicatorId?: Types.ObjectId | null;
  createdAt: Date;
}

const toEvidence = (d: LeanEvidence): EvidenceRecord => ({
  id: d._id.toHexString(),
  projectId: d.projectId.toHexString(),
  ownerId: d.ownerId.toHexString(),
  originalName: d.originalName,
  mimeType: d.mimeType,
  sizeBytes: d.sizeBytes,
  sha256: d.sha256,
  storageKey: d.storageKey,
  indicatorId: d.indicatorId?.toHexString() ?? null,
  createdAt: d.createdAt,
});

interface LeanReviewNote {
  _id: Types.ObjectId;
  projectId: Types.ObjectId;
  authorId: Types.ObjectId;
  kind: string;
  message: string;
  createdAt: Date;
}

const toReviewNote = (d: LeanReviewNote): ReviewNoteRecord => ({
  id: d._id.toHexString(),
  projectId: d.projectId.toHexString(),
  authorId: d.authorId.toHexString(),
  kind: d.kind as ReviewNoteKind,
  message: d.message,
  createdAt: d.createdAt,
});

const toUser = (d: LeanUser): UserRecord => ({
  id: d._id.toHexString(),
  email: d.email,
  displayName: d.displayName,
  passwordHash: d.passwordHash,
  roles: d.roles as PlatformRole[],
  status: d.status === 'disabled' ? 'disabled' : 'active',
  emailVerifiedAt: d.emailVerifiedAt ?? null,
  createdAt: d.createdAt,
});

const toSession = (d: LeanSession): SessionRecord => ({
  id: d._id.toHexString(),
  userId: d.userId.toHexString(),
  tokenHash: d.tokenHash,
  csrfToken: d.csrfToken,
  lastSeenAt: d.lastSeenAt,
  idleExpiresAt: d.idleExpiresAt,
  absoluteExpiresAt: d.absoluteExpiresAt,
  revokedAt: d.revokedAt ?? null,
  ipAddress: d.ipAddress ?? undefined,
  userAgent: d.userAgent ?? undefined,
});

const toOrganization = (d: LeanOrganization): OrganizationRecord => ({
  id: d._id.toHexString(),
  name: d.name,
  slug: d.slug,
  createdAt: d.createdAt,
});

const toSdg = (d: LeanSdg): SdgRecord => ({
  id: d._id.toHexString(),
  number: d.number,
  code: d.code,
  title: d.title ?? null,
  description: d.description ?? null,
  officialUrl: d.officialUrl ?? null,
  metadata: d.metadata ?? null,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toSdgTarget = (d: LeanSdgTarget): SdgTargetRecord => ({
  id: d._id.toHexString(),
  sdgId: d.sdgId.toHexString(),
  code: d.code,
  title: d.title ?? null,
  description: d.description ?? null,
  officialUrl: d.officialUrl ?? null,
  metadata: d.metadata ?? null,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toSdgIndicator = (d: LeanSdgIndicator): SdgIndicatorRecord => ({
  id: d._id.toHexString(),
  sdgId: d.sdgId.toHexString(),
  targetId: d.targetId?.toHexString() ?? null,
  code: d.code,
  title: d.title ?? null,
  description: d.description ?? null,
  officialUrl: d.officialUrl ?? null,
  metadata: d.metadata ?? null,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const tokenModel = (kind: OneTimeTokenKind) =>
  (kind === 'email_verification'
    ? EmailVerification
    : PasswordResetToken) as typeof EmailVerification;

const isDuplicateKey = (err: unknown): boolean => (err as { code?: number } | null)?.code === 11000;

/**
 * MongoDB implementation of the repositories. Note: the connection uses sanitizeFilter, so every
 * filter that legitimately needs an operator ($gt, $ne, ...) is wrapped in trusted().
 */
export function createMongoRepositories(): Repositories {
  return {
    users: {
      async list({ search, skip, limit }) {
        const filter: Record<string, unknown> = { deletedAt: null };
        if (search) {
          const pattern = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
          filter['$or'] = [{ email: pattern }, { displayName: pattern }];
        }
        const [docs, total] = await Promise.all([
          User.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean<Omit<LeanUser, 'passwordHash'>[]>(),
          User.countDocuments(filter),
        ]);
        return {
          total,
          items: docs.map((d) => ({
            id: d._id.toHexString(),
            email: d.email,
            displayName: d.displayName,
            roles: d.roles as PlatformRole[],
            status: d.status === 'disabled' ? ('disabled' as const) : ('active' as const),
            emailVerifiedAt: d.emailVerifiedAt ?? null,
            createdAt: d.createdAt,
          })),
        };
      },
      async findByEmail(email) {
        const doc = await User.findOne({ email, deletedAt: null })
          .select('+passwordHash')
          .lean<LeanUser>();
        return doc ? toUser(doc) : null;
      },
      async findById(id) {
        if (!isId(id)) return null;
        const doc = await User.findOne({ _id: id, deletedAt: null })
          .select('+passwordHash')
          .lean<LeanUser>();
        return doc ? toUser(doc) : null;
      },
      async create(data) {
        try {
          const doc = await User.create({
            email: data.email,
            displayName: data.displayName,
            passwordHash: data.passwordHash,
            roles: data.roles,
          });
          return toUser(doc.toObject() as unknown as LeanUser);
        } catch (err) {
          if (isDuplicateKey(err)) throw new DuplicateEmailError();
          throw err;
        }
      },
      async setEmailVerified(id, at) {
        if (isId(id)) await User.updateOne({ _id: id }, { $set: { emailVerifiedAt: at } });
      },
      async setPasswordHash(id, passwordHash) {
        if (isId(id)) await User.updateOne({ _id: id }, { $set: { passwordHash } });
      },
      async setDisplayName(id, displayName) {
        if (isId(id)) await User.updateOne({ _id: id }, { $set: { displayName } });
      },
      async setRoles(id, roles) {
        if (isId(id)) await User.updateOne({ _id: id }, { $set: { roles } });
      },
    },

    sessions: {
      async create(data) {
        const doc = await Session.create({
          ...data,
          userId: new Types.ObjectId(data.userId),
          revokedAt: null,
        });
        return toSession(doc.toObject() as unknown as LeanSession);
      },
      async findByTokenHash(tokenHash) {
        const doc = await Session.findOne({ tokenHash }).lean<LeanSession>();
        return doc ? toSession(doc) : null;
      },
      async touch(id, lastSeenAt, idleExpiresAt) {
        if (isId(id)) await Session.updateOne({ _id: id }, { $set: { lastSeenAt, idleExpiresAt } });
      },
      async revoke(id, at) {
        if (isId(id))
          await Session.updateOne({ _id: id, revokedAt: null }, { $set: { revokedAt: at } });
      },
      async revokeAllForUser(userId, at, exceptId) {
        if (!isId(userId)) return 0;
        const filter = {
          userId,
          revokedAt: null,
          ...(exceptId && isId(exceptId)
            ? { _id: trusted({ $ne: new Types.ObjectId(exceptId) }) }
            : {}),
        };
        const result = await Session.updateMany(filter, { $set: { revokedAt: at } });
        return result.modifiedCount;
      },
    },

    tokens: {
      async create(kind, data) {
        await tokenModel(kind).create({ ...data, userId: new Types.ObjectId(data.userId) });
      },
      /** Atomic: only one caller can flip usedAt from null, so a link works exactly once. */
      async consume(kind, tokenHash, now): Promise<OneTimeTokenRecord | null> {
        const doc = await tokenModel(kind)
          .findOneAndUpdate(
            { tokenHash, usedAt: null, expiresAt: trusted({ $gt: now }) },
            { $set: { usedAt: now } },
          )
          .lean<LeanToken>();
        if (!doc) return null;
        return {
          id: doc._id.toHexString(),
          userId: doc.userId.toHexString(),
          tokenHash: doc.tokenHash,
          expiresAt: doc.expiresAt,
          usedAt: now,
        };
      },
      async invalidateAllForUser(kind, userId, now) {
        if (isId(userId)) {
          await tokenModel(kind).updateMany({ userId, usedAt: null }, { $set: { usedAt: now } });
        }
      },
    },

    loginAttempts: {
      async record({ email, success, ipAddress, at }) {
        await LoginAttempt.create({ email, success, ipAddress, createdAt: at });
      },
      async countFailedSince(email, since) {
        return LoginAttempt.countDocuments({
          email,
          success: false,
          createdAt: trusted({ $gte: since }),
        });
      },
      async clearFailed(email) {
        await LoginAttempt.deleteMany({ email, success: false });
      },
    },

    audit: {
      async list({ action, outcome, from, to, skip, limit }) {
        const filter: Record<string, unknown> = {};
        if (action) filter['action'] = action;
        if (outcome) filter['outcome'] = outcome;
        if (from || to) {
          filter['createdAt'] = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
        }
        const [docs, total] = await Promise.all([
          AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean<LeanAudit[]>(),
          AuditLog.countDocuments(filter),
        ]);
        return {
          total,
          items: docs.map((d) => ({
            id: d._id.toHexString(),
            action: d.action,
            outcome: d.outcome === 'failure' ? ('failure' as const) : ('success' as const),
            actorId: d.actorId?.toHexString() ?? null,
            resourceType: d.resourceType ?? null,
            resourceId: d.resourceId ?? null,
            requestId: d.requestId ?? null,
            ipAddress: d.ipAddress ?? null,
            metadata: d.metadata ?? null,
            createdAt: d.createdAt,
          })),
        };
      },
      async insert(entry) {
        await AuditLog.create({
          action: entry.action,
          outcome: entry.outcome,
          actorId: optionalId(entry.actorId),
          organizationId: optionalId(entry.organizationId),
          resourceType: entry.resourceType,
          resourceId: entry.resourceId,
          requestId: entry.requestId,
          ipAddress: entry.ipAddress,
          metadata: entry.metadata,
        });
      },
    },

    organizations: {
      async create(data) {
        const doc = await Organization.create({
          name: data.name,
          slug: data.slug,
          createdById: new Types.ObjectId(data.createdById),
        });
        return toOrganization(doc.toObject() as unknown as LeanOrganization);
      },
      async rename(id, name) {
        if (isId(id)) await Organization.updateOne({ _id: id }, { $set: { name } });
      },
      async remove(id) {
        if (!isId(id)) return;
        await OrganizationMember.deleteMany({ organizationId: id });
        await Organization.deleteOne({ _id: id });
      },
      async addMember(organizationId, userId, role) {
        await OrganizationMember.create({
          organizationId: new Types.ObjectId(organizationId),
          userId: new Types.ObjectId(userId),
          role,
        });
      },
      async findById(id) {
        if (!isId(id)) return null;
        const doc = await Organization.findOne({
          _id: id,
          deletedAt: null,
        }).lean<LeanOrganization>();
        return doc ? toOrganization(doc) : null;
      },
      async findMembership(organizationId, userId) {
        if (!isId(organizationId) || !isId(userId)) return null;
        const doc = await OrganizationMember.findOne({ organizationId, userId }).lean<LeanMember>();
        return doc ? { organizationId, userId, role: doc.role as OrganizationRole } : null;
      },
      async listForUser(userId) {
        if (!isId(userId)) return [];
        const members = await OrganizationMember.find({ userId }).lean<LeanMember[]>();
        if (members.length === 0) return [];
        const orgs = await Organization.find({
          _id: trusted({ $in: members.map((m) => m.organizationId) }),
          deletedAt: null,
        }).lean<LeanOrganization[]>();
        return members.flatMap((m) => {
          const org = orgs.find((o) => o._id.equals(m.organizationId));
          return org
            ? [{ organization: toOrganization(org), role: m.role as OrganizationRole }]
            : [];
        });
      },
      async listMembers(organizationId): Promise<MemberRecord[]> {
        if (!isId(organizationId)) return [];
        const members = await OrganizationMember.find({ organizationId }).lean<LeanMember[]>();
        const users = await User.find({ _id: trusted({ $in: members.map((m) => m.userId) }) })
          .select('displayName')
          .lean<{ _id: Types.ObjectId; displayName: string }[]>();
        return members.map((m) => ({
          userId: m.userId.toHexString(),
          displayName: users.find((u) => u._id.equals(m.userId))?.displayName ?? 'Unknown',
          role: m.role as OrganizationRole,
        }));
      },
    },
    sdgs: {
      async listSDGs() {
        const docs = await SDG.find({ deletedAt: null }).sort({ number: 1 }).lean<LeanSdg[]>();

        return docs.map(toSdg);
      },

      async findSDGByNumber(number) {
        const doc = await SDG.findOne({
          number,
          deletedAt: null,
        }).lean<LeanSdg>();

        return doc ? toSdg(doc) : null;
      },

      async listTargetsBySdgId(sdgId) {
        if (!isId(sdgId)) return [];

        const docs = await SDGTarget.find({
          sdgId: new Types.ObjectId(sdgId),
          deletedAt: null,
        })
          .sort({ code: 1 })
          .lean<LeanSdgTarget[]>();

        return docs.map(toSdgTarget);
      },
      async findTargetsByIds(ids) {
        const valid = ids.filter(isId);
        if (valid.length === 0) return [];
        const docs = await SDGTarget.find({
          _id: trusted({ $in: valid.map((value) => new Types.ObjectId(value)) }),
          deletedAt: null,
        }).lean<LeanSdgTarget[]>();
        return docs.map(toSdgTarget);
      },

      async findIndicatorsByIds(ids) {
        const valid = ids.filter(isId);
        if (valid.length === 0) return [];
        const docs = await SDGIndicator.find({
          _id: trusted({ $in: valid.map((value) => new Types.ObjectId(value)) }),
          deletedAt: null,
        }).lean<LeanSdgIndicator[]>();
        return docs.map(toSdgIndicator);
      },

      async listIndicatorsBySdgId(sdgId) {
        if (!isId(sdgId)) return [];

        const docs = await SDGIndicator.find({
          sdgId: new Types.ObjectId(sdgId),
          deletedAt: null,
        })
          .sort({ code: 1 })
          .lean<LeanSdgIndicator[]>();

        return docs.map(toSdgIndicator);
      },
    },
    projects: {
      async create(data) {
        const doc = await Project.create({
          ...data,
          ownerId: new Types.ObjectId(data.ownerId),
          organizationId: optionalId(data.organizationId),
        });
        return toProject(doc.toObject() as unknown as LeanProject);
      },
      async listByOwner(ownerId) {
        if (!isId(ownerId)) return [];
        const docs = await Project.find({ ownerId, deletedAt: null })
          .sort({ createdAt: -1 })
          .lean<LeanProject[]>();
        return docs.map(toProject);
      },
      async findById(id) {
        if (!isId(id)) return null;
        const doc = await Project.findOne({ _id: id, deletedAt: null }).lean<LeanProject>();
        return doc ? toProject(doc) : null;
      },
      async update(id, data) {
        if (!isId(id)) return null;
        const doc = await Project.findOneAndUpdate(
          { _id: id, deletedAt: null },
          { $set: { ...data, organizationId: optionalId(data.organizationId) } },
          { returnDocument: 'after' },
        ).lean<LeanProject>();
        return doc ? toProject(doc) : null;
      },
      async softDelete(id) {
        if (isId(id)) await Project.updateOne({ _id: id }, { $set: { deletedAt: new Date() } });
      },
      async setAlignment(id, targetIds, indicatorIds) {
        if (!isId(id)) return null;
        const doc = await Project.findOneAndUpdate(
          { _id: id, deletedAt: null },
          {
            $set: {
              targetIds: targetIds.map((value) => new Types.ObjectId(value)),
              indicatorIds: indicatorIds.map((value) => new Types.ObjectId(value)),
            },
          },
          { returnDocument: 'after' },
        ).lean<LeanProject>();
        return doc ? toProject(doc) : null;
      },
      async assignCode(id, code) {
        if (!isId(id)) return null;

        try {
          const doc = await Project.findOneAndUpdate(
            { _id: id, deletedAt: null, code: null },
            { $set: { code } },
            { returnDocument: 'after' },
          ).lean<LeanProject>();

          return doc ? toProject(doc) : null;
        } catch (err) {
          if (isDuplicateKey(err)) throw new DuplicateCodeError();
          throw err;
        }
      },
      async transition(id, from, to, submittedAt) {
        if (!isId(id)) return null;
        const doc = await Project.findOneAndUpdate(
          { _id: id, deletedAt: null, status: from },
          { $set: { status: to, submittedAt } },
          { returnDocument: 'after' },
        ).lean<LeanProject>();
        return doc ? toProject(doc) : null;
      },
      async listByStatus(statuses) {
        const docs = await Project.find({
          status: trusted({ $in: statuses }),
          deletedAt: null,
        })
          .sort({ submittedAt: 1 })
          .lean<LeanProject[]>();
        return docs.map(toProject);
      },
      async transitionReview(id, from, to, reviewerId) {
        if (!isId(id)) return null;
        const doc = await Project.findOneAndUpdate(
          { _id: id, deletedAt: null, status: from },
          {
            $set: {
              status: to,
              reviewerId: reviewerId ? new Types.ObjectId(reviewerId) : null,
            },
          },
          { returnDocument: 'after' },
        ).lean<LeanProject>();
        return doc ? toProject(doc) : null;
      },
    },
    evidence: {
      async create(data) {
        const doc = await Evidence.create({
          ...data,
          projectId: new Types.ObjectId(data.projectId),
          ownerId: new Types.ObjectId(data.ownerId),
        });
        return toEvidence(doc.toObject() as unknown as LeanEvidence);
      },
      async listByProject(projectId) {
        if (!isId(projectId)) return [];
        const docs = await Evidence.find({ projectId, deletedAt: null })
          .sort({ createdAt: -1 })
          .lean<LeanEvidence[]>();
        return docs.map(toEvidence);
      },
      async findById(id) {
        if (!isId(id)) return null;
        const doc = await Evidence.findOne({ _id: id, deletedAt: null }).lean<LeanEvidence>();
        return doc ? toEvidence(doc) : null;
      },
      async softDelete(id) {
        if (isId(id)) await Evidence.updateOne({ _id: id }, { $set: { deletedAt: new Date() } });
      },
      async setIndicator(id, indicatorId) {
        if (!isId(id)) return null;
        const doc = await Evidence.findOneAndUpdate(
          { _id: id, deletedAt: null },
          { $set: { indicatorId: optionalId(indicatorId) } },
          { returnDocument: 'after' },
        ).lean<LeanEvidence>();
        return doc ? toEvidence(doc) : null;
      },
      async unlinkExcept(projectId, keepIndicatorIds) {
        if (!isId(projectId)) return;
        const keep = keepIndicatorIds.filter(isId).map((value) => new Types.ObjectId(value));
        await Evidence.updateMany(
          { projectId, deletedAt: null, indicatorId: trusted({ $nin: keep, $ne: null }) },
          { $set: { indicatorId: null } },
        );
      },
    },
    reports: new MongoReportRepository(),
    certificates: new MongoCertificateRepository(),
    content: new MongoContentRepository(),
    reviewNotes: {
      async create(data) {
        const doc = await ReviewNote.create({
          ...data,
          projectId: new Types.ObjectId(data.projectId),
          authorId: new Types.ObjectId(data.authorId),
        });
        return toReviewNote(doc.toObject() as unknown as LeanReviewNote);
      },
      async listByProject(projectId) {
        if (!isId(projectId)) return [];
        const docs = await ReviewNote.find({ projectId })
          .sort({ createdAt: 1 })
          .lean<LeanReviewNote[]>();
        return docs.map(toReviewNote);
      },
    },
  };
}
