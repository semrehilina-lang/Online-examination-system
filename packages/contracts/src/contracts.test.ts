import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './client';
import { decimalScore, pageQuery, problemDetails, utcTimestamp } from './common';
import { buildPath, pathPattern } from './endpoint';
import { endpoints } from './index';
import { loginBody, loginResult } from './schemas/identity';

const json = (status: number, body: unknown, contentType = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': contentType } });

const session = {
  audience: 'MANAGEMENT',
  user: {
    id: '0193f2a0-0000-7000-8000-000000000001',
    displayName: 'Ruth Achieng',
    givenName: 'Ruth',
    familyName: 'Achieng',
    email: 'admin@greenfield.example',
    username: null,
    locale: 'en',
    mfaEnabled: true,
  },
  csrfToken: 'csrf-token-0123456789abcdef',
  mfaVerifiedAt: '2026-12-21T08:00:00.000Z',
  idleExpiresAt: '2026-12-21T08:30:00.000Z',
  absoluteExpiresAt: '2026-12-21T20:00:00.000Z',
};

describe('API conventions (SYSTEM_ARCHITECTURE.md 12)', () => {
  it('uses UTC timestamps with Z only', () => {
    expect(utcTimestamp.safeParse('2027-03-01T09:30:00.000Z').success).toBe(true);
    expect(utcTimestamp.safeParse('2027-03-01T12:30:00.000+03:00').success).toBe(false);
    expect(utcTimestamp.safeParse('2027-03-01').success).toBe(false);
  });

  it('uses two-decimal strings for scores', () => {
    expect(decimalScore.safeParse('7.50').success).toBe(true);
    expect(decimalScore.safeParse('7.5').success).toBe(false);
    expect(decimalScore.safeParse(7.5).success).toBe(false);
  });

  it('caps page size at 100 and defaults to 25', () => {
    expect(pageQuery.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(pageQuery.safeParse({ pageSize: 101 }).success).toBe(false);
  });

  it('puts every endpoint under /api/v1 with a unique id', () => {
    const all = Object.values(endpoints).flatMap((group) => Object.values(group));
    expect(all.every((e) => e.path.startsWith('/api/v1/'))).toBe(true);
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
    expect(all.filter((e) => e.method !== 'GET' && e.auth === 'session').every((e) => e.csrf)).toBe(
      true,
    );
  });

  it('rejects unknown fields on request bodies', () => {
    expect(
      loginBody.safeParse({ identifier: 'a', password: 'b', role: 'SUPER_ADMIN' }).success,
    ).toBe(false);
  });

  it('builds and matches paths with encoded parameters', () => {
    expect(buildPath('/api/v1/institutions/:slug/context', { slug: 'green field' })).toBe(
      '/api/v1/institutions/green%20field/context',
    );
    expect(
      pathPattern('/api/v1/institutions/:slug/context').exec(
        '/api/v1/institutions/highland/context',
      )?.groups,
    ).toEqual({
      slug: 'highland',
    });
  });
});

describe('typed API client', () => {
  it('validates the response and keeps the CSRF token issued at sign-in', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(200, { status: 'AUTHENTICATED', session }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = createApiClient({ fetch: fetchMock });

    const result = await client.request(endpoints.identity.login, {
      body: { identifier: 'admin@greenfield.example', password: 'secret' },
    });
    expect(loginResult.parse(result).status).toBe('AUTHENTICATED');
    expect(client.getCsrfToken()).toBe(session.csrfToken);

    await client.request(endpoints.identity.logout, {});
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe('/api/v1/auth/logout');
    expect(init.headers['X-CSRF-Token']).toBe(session.csrfToken);
    expect(init.credentials).toBe('same-origin');
  });

  it('turns problem details into ApiError with a stable code', async () => {
    const problem = {
      type: 'https://docs.example/errors/not-found',
      title: 'Not found',
      status: 404,
      code: 'NOT_FOUND',
      requestId: 'req-1',
    };
    expect(problemDetails.parse(problem)).toEqual(problem);
    const client = createApiClient({
      fetch: vi.fn().mockResolvedValue(json(404, problem, 'application/problem+json')),
    });
    const error = await client
      .request(endpoints.identity.institutionContext, { params: { slug: 'highland' } })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('NOT_FOUND');
    expect((error as ApiError).status).toBe(404);
  });

  it('reports network failures as SERVICE_UNAVAILABLE', async () => {
    const client = createApiClient({
      fetch: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    });
    const error = (await client
      .request(endpoints.identity.me, {})
      .catch((e: unknown) => e)) as ApiError;
    expect(error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('fails loudly when a response does not match the contract', async () => {
    const client = createApiClient({
      fetch: vi.fn().mockResolvedValue(json(200, { user: { id: 'not-a-uuid' } })),
    });
    await expect(client.request(endpoints.identity.me, {})).rejects.toThrow();
  });

  it('validates input before sending', async () => {
    const fetchMock = vi.fn();
    const client = createApiClient({ fetch: fetchMock });
    await expect(
      client.request(endpoints.identity.institutionContext, { params: { slug: 'Not A Slug!' } }),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
