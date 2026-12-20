import { problemDetails, type ProblemDetails } from './common';
import { type AnyEndpoint, buildPath, type EndpointInput, type EndpointResponse } from './endpoint';
import { type ErrorCode, errorTitle } from './errors';

/** An API failure, always carrying RFC 9457 problem details. Screens switch on `code`. */
export class ApiError extends Error {
  readonly problem: ProblemDetails;
  constructor(problem: ProblemDetails) {
    super(problem.detail ?? problem.title);
    this.name = 'ApiError';
    this.problem = problem;
  }
  get status(): number {
    return this.problem.status;
  }
  get code(): ErrorCode {
    return this.problem.code;
  }
  /** Field errors keyed by dotted path, for inline form messages. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const e of this.problem.errors ?? []) {
      const key = e.path.join('.');
      out[key] ??= e.message;
    }
    return out;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

function localProblem(code: ErrorCode, status: number, detail: string): ProblemDetails {
  return {
    type: `about:blank#${code.toLowerCase()}`,
    title: errorTitle[code],
    status,
    code,
    detail,
    requestId: 'client',
  };
}

export interface ApiClientOptions {
  /** Origin-relative by default: browsers call the API on their own origin (ADR-033). */
  baseUrl?: string;
  fetch?: typeof fetch;
}

export interface RequestOptions {
  signal?: AbortSignal;
  /** Required by the contract for exam submission and credential batches. */
  idempotencyKey?: string;
  /** Optimistic concurrency: the resource's `version`. */
  ifMatch?: number;
}

export interface ApiClient {
  request<E extends AnyEndpoint>(
    endpoint: E,
    input: EndpointInput<E>,
    options?: RequestOptions,
  ): Promise<EndpointResponse<E>>;
  setCsrfToken(token: string | undefined): void;
  getCsrfToken(): string | undefined;
}

/**
 * Typed client over `fetch`. Inputs are validated with the contract before sending and
 * responses are parsed with the contract on arrival, so drift between screens, mocks and
 * the API fails loudly in development and tests.
 */
export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  const baseUrl = options.baseUrl ?? '';
  const doFetch =
    options.fetch ?? ((...args: Parameters<typeof fetch>) => globalThis.fetch(...args));
  let csrfToken: string | undefined;

  async function request<E extends AnyEndpoint>(
    endpoint: E,
    input: EndpointInput<E>,
    requestOptions: RequestOptions = {},
  ): Promise<EndpointResponse<E>> {
    const params = endpoint.params ? endpoint.params.parse(input.params) : undefined;
    let url = baseUrl + buildPath(endpoint.path, params as Record<string, string> | undefined);
    if (endpoint.query && input.query !== undefined) {
      const query = endpoint.query.parse(input.query) as Record<string, unknown>;
      const search = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
      }
      const qs = search.toString();
      if (qs) url += `?${qs}`;
    }
    const headers: Record<string, string> = {
      Accept: 'application/json, application/problem+json',
    };
    let body: string | undefined;
    if (endpoint.body) {
      body = JSON.stringify(endpoint.body.parse(input.body));
      headers['Content-Type'] = 'application/json';
    }
    if (endpoint.csrf && csrfToken) headers['X-CSRF-Token'] = csrfToken;
    if (requestOptions.idempotencyKey) headers['Idempotency-Key'] = requestOptions.idempotencyKey;
    if (requestOptions.ifMatch !== undefined) headers['If-Match'] = `"${requestOptions.ifMatch}"`;

    let response: Response;
    try {
      response = await doFetch(url, {
        method: endpoint.method,
        headers,
        body,
        credentials: 'same-origin',
        signal: requestOptions.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      throw new ApiError(
        localProblem(
          'SERVICE_UNAVAILABLE',
          503,
          'The server could not be reached. Check your connection and try again.',
        ),
      );
    }

    if (response.status === 204) {
      if (endpoint.successStatus !== 204) {
        throw new ApiError(
          localProblem('INTERNAL_ERROR', 500, `Unexpected empty response from ${endpoint.id}.`),
        );
      }
      return undefined as EndpointResponse<E>;
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new ApiError(
        localProblem(
          response.ok ? 'INTERNAL_ERROR' : 'SERVICE_UNAVAILABLE',
          response.status || 500,
          'The server sent an unreadable response.',
        ),
      );
    }

    if (!response.ok) {
      const parsed = problemDetails.safeParse(json);
      if (parsed.success) {
        if (parsed.data.code === 'UNAUTHENTICATED') csrfToken = undefined;
        throw new ApiError(parsed.data);
      }
      throw new ApiError(
        localProblem('INTERNAL_ERROR', response.status, 'The server sent an unexpected error.'),
      );
    }

    const result = endpoint.response.parse(json) as EndpointResponse<E>;
    const issued = endpoint.csrfTokenFrom?.(result);
    if (issued) csrfToken = issued;
    return result;
  }

  return {
    request,
    setCsrfToken: (token) => {
      csrfToken = token;
    },
    getCsrfToken: () => csrfToken,
  };
}
