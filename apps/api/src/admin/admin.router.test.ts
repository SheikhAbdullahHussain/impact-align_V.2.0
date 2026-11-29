import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { PlatformRole } from '@impactalign/types';
import { buildTestContext } from '../test-utils';
import { STRONG_PASSWORD } from '../testing/auth-context';

type Ctx = ReturnType<typeof buildTestContext>;

async function signIn(t: Ctx, address: string, roles?: PlatformRole[]) {
  await t.signUp(address);
  if (roles) t.repos.data.users.find((u) => u.email === address)!.roles = roles;
  const agent = request.agent(t.app);
  const res = await agent
    .post('/api/v1/auth/login')
    .send({ email: address, password: STRONG_PASSWORD });
  return { agent, csrf: res.body.csrfToken as string };
}
type Person = Awaited<ReturnType<typeof signIn>>;

const put = (p: Person, url: string, body: object) =>
  p.agent.put(url).set('X-CSRF-Token', p.csrf).send(body);

const USERS = '/api/v1/admin/users';
const AUDIT = '/api/v1/admin/audit';

describe('admin users list', () => {
  it('needs a signed-in staff account', async () => {
    const t = buildTestContext();
    expect((await request(t.app).get(USERS)).status).toBe(401);
    const user = await signIn(t, 'user@example.org');
    expect((await user.agent.get(USERS)).status).toBe(403);
    const assessor = await signIn(t, 'assessor@example.org', ['ASSESSOR']);
    expect((await assessor.agent.get(USERS)).status).toBe(403);
  });

  it('lists users without any secret fields and can search', async () => {
    const t = buildTestContext();
    const admin = await signIn(t, 'admin@example.org', ['ADMIN']);
    await signIn(t, 'maria@example.org');

    const all = await admin.agent.get(USERS);
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.pageSize).toBe(25);
    expect(JSON.stringify(all.body)).not.toContain('passwordHash');

    const found = await admin.agent.get(`${USERS}?search=maria`);
    expect(found.body.items.map((u: { email: string }) => u.email)).toEqual(['maria@example.org']);
  });

  it('rejects a bad page number', async () => {
    const t = buildTestContext();
    const admin = await signIn(t, 'admin@example.org', ['ADMIN']);
    expect((await admin.agent.get(`${USERS}?page=0`)).status).toBe(400);
  });
});

describe('admin audit log', () => {
  it('needs the audit permission', async () => {
    const t = buildTestContext();
    expect((await request(t.app).get(AUDIT)).status).toBe(401);
    const assessor = await signIn(t, 'assessor@example.org', ['ASSESSOR']);
    expect((await assessor.agent.get(AUDIT)).status).toBe(403);
  });

  it('shows a role change with before and after, newest first', async () => {
    const t = buildTestContext();
    const admin = await signIn(t, 'admin@example.org', ['ADMIN']);
    await signIn(t, 'maria@example.org');
    const target = t.repos.data.users.find((u) => u.email === 'maria@example.org')!;

    const changed = await put(admin, `/api/v1/users/${target.id}/roles`, { roles: ['RESEARCHER'] });
    expect(changed.status).toBe(200);

    const res = await admin.agent.get(`${AUDIT}?action=ROLE_CHANGED&outcome=success`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].metadata).toEqual({ before: ['PROFESSIONAL'], after: ['RESEARCHER'] });
    expect(res.body.items[0].resourceId).toBe(target.id);
  });

  it('never returns metadata keys outside the safe list', async () => {
    const t = buildTestContext();
    const admin = await signIn(t, 'admin@example.org', ['ADMIN']);
    await t.audit.record({
      action: 'CONTENT_UPDATED',
      outcome: 'success',
      metadata: { kind: 'FAQ', token: 'super-secret', nested: { a: 1 } },
    });

    const res = await admin.agent.get(`${AUDIT}?action=CONTENT_UPDATED`);
    expect(res.body.items[0].metadata).toEqual({ kind: 'FAQ' });
    expect(JSON.stringify(res.body)).not.toContain('super-secret');
  });

  it('rejects an unknown action filter', async () => {
    const t = buildTestContext();
    const admin = await signIn(t, 'admin@example.org', ['ADMIN']);
    expect((await admin.agent.get(`${AUDIT}?action=NOT_AN_EVENT`)).status).toBe(400);
  });
});
