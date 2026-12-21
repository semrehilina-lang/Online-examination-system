import { endpoints, hasPermission, type MeResponse } from '@oes/contracts';
import { type ApiClient, ApiError, createApiClient } from '@oes/contracts/client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setupMockServer } from './node';
import { DEV_PASSWORD, DEV_TOTP_CODE, institutionIds } from './seed';
import { devAccounts } from './dev-accounts';

const M = 'http://management.test';
const S = 'http://student.test';
let clock = new Date('2026-12-21T08:00:00Z');
const now = () => clock;

const { server, stores } = setupMockServer([
  { baseUrl: M, audience: 'MANAGEMENT', now },
  { baseUrl: S, audience: 'STUDENT', now },
]);
const { identity } = endpoints;

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  stores.forEach((s) => {
    s.reset();
    s.setControls({});
  });
  clock = new Date('2026-12-21T08:00:00Z');
});
afterAll(() => server.close());

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error('Expected the request to fail');
}

async function signIn(baseUrl: string, identifier: string): Promise<ApiClient> {
  const client = createApiClient({ baseUrl });
  const result = await client.request(identity.login, {
    body: { identifier, password: DEV_PASSWORD },
  });
  if (result.status === 'MFA_REQUIRED') {
    await client.request(identity.verifyMfa, {
      body: { challengeId: result.challengeId, code: DEV_TOTP_CODE },
    });
  }
  return client;
}

describe('sign-in', () => {
  it('signs in every development account on its portal', async () => {
    for (const account of devAccounts) {
      const client = await signIn(account.portal === 'STUDENT' ? S : M, account.identifier);
      const session = await client.request(identity.session, {});
      expect(session.audience).toBe(account.portal);
      expect(session.user.displayName).toBe(account.name);
      expect(session.mfaVerifiedAt !== null).toBe(account.mfa);
    }
  });

  it('asks for MFA before issuing an admin session and rejects a wrong code', async () => {
    const client = createApiClient({ baseUrl: M });
    const result = await client.request(identity.login, {
      body: { identifier: 'admin@greenfield.example', password: DEV_PASSWORD },
    });
    expect(result.status).toBe('MFA_REQUIRED');
    if (result.status !== 'MFA_REQUIRED') return;
    expect((await failure(client.request(identity.session, {}))).code).toBe('UNAUTHENTICATED');
    const wrong = await failure(
      client.request(identity.verifyMfa, {
        body: { challengeId: result.challengeId, code: '000000' },
      }),
    );
    expect(wrong.code).toBe('MFA_INVALID');
    const session = await client.request(identity.verifyMfa, {
      body: { challengeId: result.challengeId, code: DEV_TOTP_CODE },
    });
    expect(session.mfaVerifiedAt).toBe(clock.toISOString());
    // The challenge is single use.
    const reused = await failure(
      client.request(identity.verifyMfa, {
        body: { challengeId: result.challengeId, code: DEV_TOTP_CODE },
      }),
    );
    expect(reused.code).toBe('MFA_CHALLENGE_EXPIRED');
  });

  it('expires MFA challenges after five minutes', async () => {
    const client = createApiClient({ baseUrl: M });
    const result = await client.request(identity.login, {
      body: { identifier: 'superadmin@platform.example', password: DEV_PASSWORD },
    });
    if (result.status !== 'MFA_REQUIRED') throw new Error('expected MFA');
    clock = new Date(clock.getTime() + 5 * 60_000 + 1);
    const error = await failure(
      client.request(identity.verifyMfa, {
        body: { challengeId: result.challengeId, code: DEV_TOTP_CODE },
      }),
    );
    expect(error.code).toBe('MFA_CHALLENGE_EXPIRED');
    expect(error.status).toBe(410);
  });

  it('gives the same answer for an unknown account and a wrong password', async () => {
    const client = createApiClient({ baseUrl: M });
    const unknown = await failure(
      client.request(identity.login, {
        body: { identifier: 'nobody@example.org', password: DEV_PASSWORD },
      }),
    );
    const wrong = await failure(
      client.request(identity.login, {
        body: { identifier: 'j.njoroge@greenfield.example', password: 'nope' },
      }),
    );
    expect(unknown.code).toBe('INVALID_CREDENTIALS');
    expect(wrong.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.problem.detail).toBe(wrong.problem.detail);
    expect(unknown.status).toBe(401);
  });

  it('rate-limits an account after five failures in 15 minutes', async () => {
    const client = createApiClient({ baseUrl: M });
    const body = { identifier: 'J.Njoroge@greenfield.example', password: 'wrong' };
    for (let i = 0; i < 5; i += 1) {
      expect((await failure(client.request(identity.login, { body }))).code).toBe(
        'INVALID_CREDENTIALS',
      );
    }
    const limited = await failure(
      client.request(identity.login, { body: { ...body, password: DEV_PASSWORD } }),
    );
    expect(limited.code).toBe('RATE_LIMITED');
    expect(limited.status).toBe(429);
    clock = new Date(clock.getTime() + 15 * 60_000 + 1);
    const ok = await client.request(identity.login, { body: { ...body, password: DEV_PASSWORD } });
    expect(ok.status).toBe('AUTHENTICATED');
  });

  it('refuses disabled accounts and the wrong portal', async () => {
    const m = createApiClient({ baseUrl: M });
    const s = createApiClient({ baseUrl: S });
    const disabled = await failure(
      m.request(identity.login, {
        body: { identifier: 'former.staff@greenfield.example', password: DEV_PASSWORD },
      }),
    );
    expect(disabled.code).toBe('ACCOUNT_DISABLED');
    const studentOnManagement = await failure(
      m.request(identity.login, {
        body: { identifier: 'abel.girma@highland.example', password: DEV_PASSWORD },
      }),
    );
    expect(studentOnManagement.code).toBe('PORTAL_NOT_AVAILABLE');
    const teacherOnStudent = await failure(
      s.request(identity.login, {
        body: { identifier: 'j.njoroge@greenfield.example', password: DEV_PASSWORD },
      }),
    );
    expect(teacherOnStudent.code).toBe('PORTAL_NOT_AVAILABLE');
    // Only membership is in a suspended institution.
    const suspended = await failure(
      m.request(identity.login, {
        body: { identifier: 'admin@summit.example', password: DEV_PASSWORD },
      }),
    );
    expect(suspended.code).toBe('PORTAL_NOT_AVAILABLE');
  });

  it('answers malformed input with field errors', async () => {
    const response = await fetch(`${M}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '', password: 'x', extra: true }),
    });
    expect(response.status).toBe(422);
    expect(response.headers.get('Content-Type')).toContain('application/problem+json');
    const problem = (await response.json()) as { code: string; errors: { path: string[] }[] };
    expect(problem.code).toBe('VALIDATION_FAILED');
    expect(problem.errors.map((e) => e.path.join('.'))).toContain('identifier');
  });
});

describe('sessions', () => {
  it('requires the CSRF token on mutations', async () => {
    const client = await signIn(M, 'j.njoroge@greenfield.example');
    const token = client.getCsrfToken();
    client.setCsrfToken('forged-token-forged-token');
    expect((await failure(client.request(identity.logout, {}))).code).toBe('CSRF_FAILED');
    client.setCsrfToken(token);
    await client.request(identity.logout, {});
    expect((await failure(client.request(identity.me, {}))).code).toBe('UNAUTHENTICATED');
  });

  it('ends a management session after 30 idle minutes', async () => {
    const client = await signIn(M, 'j.njoroge@greenfield.example');
    clock = new Date(clock.getTime() + 29 * 60_000);
    await client.request(identity.me, {});
    clock = new Date(clock.getTime() + 29 * 60_000);
    await client.request(identity.me, {});
    clock = new Date(clock.getTime() + 31 * 60_000);
    expect((await failure(client.request(identity.me, {}))).code).toBe('UNAUTHENTICATED');
  });

  it('keeps portal sessions apart', async () => {
    await signIn(M, 'e.nakato@highland.example');
    const student = createApiClient({ baseUrl: S });
    expect((await failure(student.request(identity.me, {}))).code).toBe('UNAUTHENTICATED');
  });
});

describe('me and institution context', () => {
  const contextFor = (client: ApiClient, slug: string) =>
    client.request(identity.institutionContext, { params: { slug } });

  it('lists the platform roles and permissions of a Super Admin', async () => {
    const client = await signIn(M, 'superadmin@platform.example');
    const me: MeResponse = await client.request(identity.me, {});
    expect(me.platformRoles).toEqual(['SUPER_ADMIN']);
    expect(hasPermission(me.platformPermissions, 'platform.applications.review')).toBe(true);
    expect(me.memberships).toEqual([]);
  });

  it('gives each institution its own roles for a multi-institution user', async () => {
    const management = await signIn(M, 'e.nakato@highland.example');
    const me = await management.request(identity.me, {});
    expect(me.memberships.map((m) => [m.institution.slug, m.roles])).toEqual([
      ['greenfield', ['TEACHER']],
      ['highland', ['TEACHER']],
      ['summit', ['TEACHER']],
    ]);
    const highland = await contextFor(management, 'highland');
    expect(highland.membership.roles).toEqual(['TEACHER']);
    expect(
      hasPermission(highland.membership.permissions, { permission: 'exams.view', scopes: ['O'] }),
    ).toBe(true);
    expect(hasPermission(highland.membership.permissions, 'institution.users.manage')).toBe(false);

    const student = await signIn(S, 'e.nakato@highland.example');
    const studentMe = await student.request(identity.me, {});
    expect(studentMe.memberships.map((m) => [m.institution.slug, m.roles])).toEqual([
      ['highland', ['STUDENT']],
    ]);
    expect((await failure(contextFor(student, 'greenfield'))).code).toBe('NOT_FOUND');
  });

  it('returns 404 for another tenant, an unknown slug and a suspended institution', async () => {
    const admin = await signIn(M, 'admin@greenfield.example');
    const own = await contextFor(admin, 'greenfield');
    expect(own.institution.id).toBe(institutionIds.greenfield);
    expect(hasPermission(own.membership.permissions, 'institution.users.manage')).toBe(true);
    for (const slug of ['highland', 'no-such-place', 'riverside']) {
      const error = await failure(contextFor(admin, slug));
      expect(error.code).toBe('NOT_FOUND');
      expect(error.status).toBe(404);
    }
    const esther = await signIn(M, 'e.nakato@highland.example');
    expect((await failure(contextFor(esther, 'summit'))).code).toBe('NOT_FOUND');
  });

  it('does not give platform staff access to tenant context by role alone', async () => {
    const admin = await signIn(M, 'superadmin@platform.example');
    expect((await failure(contextFor(admin, 'greenfield'))).code).toBe('NOT_FOUND');
  });
});

describe('developer controls', () => {
  it('forces a failure for one endpoint', async () => {
    const client = await signIn(M, 'j.njoroge@greenfield.example');
    stores[0]!.setControls({ fail: { 'me.get': 'SERVICE_UNAVAILABLE' } });
    const error = await failure(client.request(identity.me, {}));
    expect(error.code).toBe('SERVICE_UNAVAILABLE');
    expect(error.status).toBe(503);
  });
});
