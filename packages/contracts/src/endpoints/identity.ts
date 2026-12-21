import { noContent } from '../common';
import { defineEndpoint } from '../endpoint';
import {
  institutionContext,
  institutionSlugParams,
  loginBody,
  loginResult,
  meResponse,
  mfaVerifyBody,
  sessionInfo,
} from '../schemas/identity';

const userAudiences = ['MANAGEMENT', 'STUDENT'] as const;

/**
 * Identity and session endpoints. The audience (management or student portal) comes from
 * the API path prefix the app's rewrite adds, never from the body (ADR-033).
 */
export const identityEndpoints = {
  login: defineEndpoint({
    id: 'auth.login',
    method: 'POST',
    path: '/api/v1/auth/login',
    body: loginBody,
    response: loginResult,
    successStatus: 200,
    auth: 'public',
    audiences: userAudiences,
    // Pre-session: protected by the Origin check and rate limits instead of a CSRF token.
    csrf: false,
    errors: ['INVALID_CREDENTIALS', 'PORTAL_NOT_AVAILABLE', 'ACCOUNT_DISABLED', 'RATE_LIMITED'],
    csrfTokenFrom: (r) => (r.status === 'AUTHENTICATED' ? r.session.csrfToken : undefined),
  }),
  verifyMfa: defineEndpoint({
    id: 'auth.mfa.verify',
    method: 'POST',
    path: '/api/v1/auth/mfa/verify',
    body: mfaVerifyBody,
    response: sessionInfo,
    successStatus: 200,
    auth: 'public',
    audiences: userAudiences,
    csrf: false,
    errors: ['MFA_INVALID', 'MFA_CHALLENGE_EXPIRED', 'RATE_LIMITED'],
    csrfTokenFrom: (r) => r.csrfToken,
  }),
  session: defineEndpoint({
    id: 'auth.session',
    method: 'GET',
    path: '/api/v1/auth/session',
    response: sessionInfo,
    successStatus: 200,
    auth: 'session',
    audiences: userAudiences,
    csrfTokenFrom: (r) => r.csrfToken,
  }),
  logout: defineEndpoint({
    id: 'auth.logout',
    method: 'POST',
    path: '/api/v1/auth/logout',
    response: noContent,
    successStatus: 204,
    auth: 'session',
    audiences: userAudiences,
  }),
  me: defineEndpoint({
    id: 'me.get',
    method: 'GET',
    path: '/api/v1/me',
    response: meResponse,
    successStatus: 200,
    auth: 'session',
    audiences: userAudiences,
  }),
  institutionContext: defineEndpoint({
    id: 'institutions.context',
    method: 'GET',
    path: '/api/v1/institutions/:slug/context',
    params: institutionSlugParams,
    response: institutionContext,
    successStatus: 200,
    auth: 'session',
    audiences: userAudiences,
    // Layer 2 only: any active membership in an active institution; otherwise 404.
    errors: ['NOT_FOUND'],
  }),
} as const;
