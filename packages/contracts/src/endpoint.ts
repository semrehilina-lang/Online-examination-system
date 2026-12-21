import type { z } from 'zod';
import type { PermissionKey } from './authz/permissions';
import type { ErrorCode } from './errors';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type Audience = 'MANAGEMENT' | 'STUDENT' | 'EXAM';

/**
 * One API endpoint (SYSTEM_ARCHITECTURE.md 12.5): method, path, inputs, success response and
 * the permission the route declares. The API validates with these schemas and the frontends
 * call through the typed client, so both sides share one definition.
 */
export interface Endpoint<
  Params extends z.ZodType | undefined = z.ZodType | undefined,
  Query extends z.ZodType | undefined = z.ZodType | undefined,
  Body extends z.ZodType | undefined = z.ZodType | undefined,
  Response extends z.ZodType = z.ZodType,
> {
  id: string;
  method: HttpMethod;
  /** Path template with `:name` parameters, always under /api/v1. */
  path: `/api/v1/${string}`;
  params: Params;
  query: Query;
  body: Body;
  response: Response;
  successStatus: 200 | 201 | 202 | 204;
  /** `public`: no session. `session`: a user session for one of `audiences`. */
  auth: 'public' | 'session' | 'candidate';
  audiences: readonly Audience[];
  /** Declared permission. Undefined for public and self-service routes (still authenticated). */
  permission?: PermissionKey;
  /** Cookie-authenticated mutation: needs the X-CSRF-Token header. */
  csrf: boolean;
  /** Error codes the route can return besides the generic ones. */
  errors: readonly ErrorCode[];
  /** For sign-in endpoints: extracts the CSRF token the session issues. */
  csrfTokenFrom?: (response: z.infer<Response>) => string | undefined;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyEndpoint = Endpoint<any, any, any, any>;

export function defineEndpoint<
  Params extends z.ZodType | undefined = undefined,
  Query extends z.ZodType | undefined = undefined,
  Body extends z.ZodType | undefined = undefined,
  Response extends z.ZodType = z.ZodType,
>(
  definition: Omit<
    Endpoint<Params, Query, Body, Response>,
    'params' | 'query' | 'body' | 'csrf' | 'errors'
  > & {
    params?: Params;
    query?: Query;
    body?: Body;
    csrf?: boolean;
    errors?: readonly ErrorCode[];
  },
): Endpoint<Params, Query, Body, Response> {
  return {
    ...definition,
    params: definition.params as Params,
    query: definition.query as Query,
    body: definition.body as Body,
    csrf: definition.csrf ?? (definition.auth === 'session' && definition.method !== 'GET'),
    errors: definition.errors ?? [],
  };
}

type InputOf<S> = S extends z.ZodType ? z.input<S> : never;

/** What a caller passes to the client for endpoint E. */
export type EndpointInput<E extends AnyEndpoint> = (E['params'] extends z.ZodType
  ? { params: InputOf<E['params']> }
  : { params?: undefined }) &
  (E['query'] extends z.ZodType ? { query?: InputOf<E['query']> } : { query?: undefined }) &
  (E['body'] extends z.ZodType ? { body: InputOf<E['body']> } : { body?: undefined });

export type EndpointResponse<E extends AnyEndpoint> = z.infer<E['response']>;

/** Fills `:name` placeholders, encoding each value. */
export function buildPath(
  template: string,
  params: Record<string, string | number> | undefined,
): string {
  return template.replace(/:([A-Za-z]+)/g, (_, name: string) => {
    const value = params?.[name];
    if (value === undefined) throw new Error(`Missing path parameter "${name}" for ${template}`);
    return encodeURIComponent(String(value));
  });
}

/** Turns a path template into a RegExp with named groups (used by the mock API). */
export function pathPattern(template: string): RegExp {
  const source = template
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:([A-Za-z]+)/g, '(?<$1>[^/]+)');
  return new RegExp(`^${source}$`);
}
