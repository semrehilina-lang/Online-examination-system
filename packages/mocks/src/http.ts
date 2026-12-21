import {
  type AnyEndpoint,
  type Audience,
  type EndpointResponse,
  type ErrorCode,
  errorStatus,
  errorTitle,
  pathPattern,
  type ProblemDetails,
} from '@oes/contracts';
import { delay, http, HttpResponse, type HttpHandler } from 'msw';
import type { z } from 'zod';
import { type MockDb, type MockSession, type MockStore, randomToken } from './state';
import type { SeedUser } from './seed';

/** Thrown inside a resolver to answer with RFC 9457 problem details. */
export class MockProblem extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly detail?: string,
    readonly errors?: ProblemDetails['errors'],
    readonly headers?: Record<string, string>,
  ) {
    super(detail ?? code);
  }
}

export function problemResponse(problem: MockProblem): Response {
  const body: ProblemDetails = {
    type: `https://docs.oes.example/problems/${problem.code.toLowerCase().replaceAll('_', '-')}`,
    title: errorTitle[problem.code],
    status: errorStatus[problem.code],
    code: problem.code,
    ...(problem.detail ? { detail: problem.detail } : {}),
    ...(problem.errors ? { errors: problem.errors } : {}),
    requestId: `mock-${randomToken(6)}`,
  };
  return HttpResponse.json(body, {
    status: body.status,
    headers: { 'Content-Type': 'application/problem+json', ...problem.headers },
  });
}

/** Session lifetimes (SECURITY_ARCHITECTURE.md 4.2), in milliseconds. */
export const sessionLifetimes: Record<MockSession['audience'], { idle: number; absolute: number }> =
  {
    MANAGEMENT: { idle: 30 * 60_000, absolute: 12 * 3_600_000 },
    STUDENT: { idle: 2 * 3_600_000, absolute: 7 * 24 * 3_600_000 },
  };

export interface MockContext {
  baseUrl: string;
  /** The portal this handler set serves; in production the rewrite prefix decides it. */
  audience: Exclude<Audience, 'EXAM'>;
  store: MockStore;
  now: () => Date;
}

export interface ResolverArgs<E extends AnyEndpoint> {
  params: E['params'] extends z.ZodType ? z.infer<E['params']> : undefined;
  query: E['query'] extends z.ZodType ? z.infer<E['query']> : undefined;
  body: E['body'] extends z.ZodType ? z.infer<E['body']> : undefined;
  request: Request;
  db: MockDb;
  ctx: MockContext;
  /** Present for `auth: 'session'` endpoints. */
  session: MockSession | undefined;
  user: SeedUser | undefined;
}

/** The signed-in caller of a session endpoint (the pipeline has already checked it). */
export function signedIn<E extends AnyEndpoint>(
  args: ResolverArgs<E>,
): { session: MockSession; user: SeedUser } {
  if (!args.session || !args.user) throw new MockProblem('UNAUTHENTICATED');
  return { session: args.session, user: args.user };
}

function zodIssues(error: z.ZodError): NonNullable<ProblemDetails['errors']> {
  return error.issues.map((issue) => ({
    path: issue.path.filter((p): p is string | number => typeof p !== 'symbol'),
    code: issue.code,
    message: issue.message,
  }));
}

/** The session behind this origin's "cookie", if it is still valid. Expired ones are removed. */
export function currentSession(db: MockDb, ctx: MockContext): MockSession | undefined {
  const session = db.sessions.find((s) => s.id === db.cookie);
  if (!session || session.audience !== ctx.audience) return undefined;
  const now = ctx.now().getTime();
  const limits = sessionLifetimes[session.audience];
  const expired =
    now - Date.parse(session.lastSeenAt) > limits.idle ||
    now - Date.parse(session.createdAt) > limits.absolute;
  const user = db.users.find((u) => u.id === session.userId);
  if (expired || !user || user.status !== 'ACTIVE') {
    db.sessions = db.sessions.filter((s) => s.id !== session.id);
    db.cookie = null;
    return undefined;
  }
  return session;
}

/**
 * Registers one contract endpoint. The pipeline mirrors the API's guard order
 * (SYSTEM_ARCHITECTURE.md 12): audience, input validation, session, CSRF, then the resolver,
 * which does the permission and tenant checks. The response is parsed with the contract so a
 * mock can never drift from it.
 */
export function route<E extends AnyEndpoint>(
  ctx: MockContext,
  endpoint: E,
  /**
   * Synchronous on purpose: the state is read, changed and saved with no await in between,
   * so concurrent requests can never overwrite each other's changes.
   */
  resolve: (args: ResolverArgs<E>) => EndpointResponse<E>,
): HttpHandler {
  const pattern = pathPattern(endpoint.path);
  const matcher = (url: URL) => pattern.test(url.pathname);
  const method = endpoint.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';

  return http[method](
    ({ request }) => {
      const url = new URL(request.url);
      const base = ctx.baseUrl ? new URL(ctx.baseUrl).origin : url.origin;
      return url.origin === base && matcher(url);
    },
    async ({ request }) => {
      const controls = ctx.store.controls();
      if (controls.latencyMs) await delay(controls.latencyMs);
      try {
        const forced = controls.fail?.[endpoint.id];
        if (forced) throw new MockProblem(forced, `Simulated failure for ${endpoint.id}.`);
        if (!endpoint.audiences.includes(ctx.audience)) throw new MockProblem('NOT_FOUND');

        const url = new URL(request.url);
        const rawParams = pattern.exec(url.pathname)?.groups ?? {};
        let params: unknown;
        if (endpoint.params) {
          const parsed = endpoint.params.safeParse(rawParams);
          if (!parsed.success) throw new MockProblem('NOT_FOUND');
          params = parsed.data;
        }
        let query: unknown;
        if (endpoint.query) {
          const parsed = endpoint.query.safeParse(Object.fromEntries(url.searchParams));
          if (!parsed.success)
            throw new MockProblem('VALIDATION_FAILED', undefined, zodIssues(parsed.error));
          query = parsed.data;
        }
        let body: unknown;
        if (endpoint.body) {
          let json: unknown;
          try {
            json = await request.json();
          } catch {
            throw new MockProblem('BAD_REQUEST', 'The request body is not valid JSON.');
          }
          const parsed = endpoint.body.safeParse(json);
          if (!parsed.success)
            throw new MockProblem('VALIDATION_FAILED', undefined, zodIssues(parsed.error));
          body = parsed.data;
        }

        // Read, change and save the state in one synchronous step; failures are saved too
        // (failed sign-ins count).
        const db = ctx.store.read();
        let result: unknown;
        try {
          let session: MockSession | undefined;
          let user: SeedUser | undefined;
          if (endpoint.auth === 'session') {
            session = currentSession(db, ctx);
            if (!session) throw new MockProblem('UNAUTHENTICATED');
            const userId = session.userId;
            user = db.users.find((u) => u.id === userId);
            if (endpoint.csrf && request.headers.get('X-CSRF-Token') !== session.csrfToken) {
              throw new MockProblem('CSRF_FAILED');
            }
            session.lastSeenAt = ctx.now().toISOString();
          }
          result = resolve({
            params,
            query,
            body,
            request,
            db,
            ctx,
            session,
            user,
          } as ResolverArgs<E>);
        } finally {
          ctx.store.write(db);
        }

        if (endpoint.successStatus === 204) return new HttpResponse(null, { status: 204 });
        const checked = endpoint.response.safeParse(result);
        if (!checked.success) {
          throw new MockProblem(
            'INTERNAL_ERROR',
            `Mock response for ${endpoint.id} does not match its contract: ${checked.error.message}`,
          );
        }
        return HttpResponse.json(checked.data as object, { status: endpoint.successStatus });
      } catch (error) {
        if (error instanceof MockProblem) return problemResponse(error);
        throw error;
      }
    },
  );
}
