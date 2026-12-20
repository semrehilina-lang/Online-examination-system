/**
 * Stable error codes (SYSTEM_ARCHITECTURE.md section 12.3). Frontends switch on `code`,
 * never on message text. Codes are only ever added, never renamed.
 */
export const errorCodes = [
  'BAD_REQUEST',
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'MFA_INVALID',
  'MFA_CHALLENGE_EXPIRED',
  'PORTAL_NOT_AVAILABLE',
  'ACCOUNT_DISABLED',
  'FORBIDDEN',
  'CSRF_FAILED',
  'STEP_UP_REQUIRED',
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'REVISION_CONFLICT',
  'INVALID_STATE_TRANSITION',
  'GONE',
  'LOCKED',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'SERVICE_UNAVAILABLE',
] as const;

export type ErrorCode = (typeof errorCodes)[number];

/** HTTP status for each error code. */
export const errorStatus: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION_FAILED: 422,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  MFA_INVALID: 401,
  MFA_CHALLENGE_EXPIRED: 410,
  PORTAL_NOT_AVAILABLE: 403,
  ACCOUNT_DISABLED: 403,
  FORBIDDEN: 403,
  CSRF_FAILED: 403,
  STEP_UP_REQUIRED: 403,
  NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  REVISION_CONFLICT: 409,
  INVALID_STATE_TRANSITION: 409,
  GONE: 410,
  LOCKED: 423,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

/** Default user-facing titles. Screens may show a more specific message per context. */
export const errorTitle: Record<ErrorCode, string> = {
  BAD_REQUEST: 'The request could not be read',
  VALIDATION_FAILED: 'Validation failed',
  UNAUTHENTICATED: 'Please sign in',
  INVALID_CREDENTIALS: 'The sign-in details are not correct',
  MFA_INVALID: 'The verification code is not correct',
  MFA_CHALLENGE_EXPIRED: 'The verification step has expired',
  PORTAL_NOT_AVAILABLE: 'This portal is not available for your account',
  ACCOUNT_DISABLED: 'This account is disabled',
  FORBIDDEN: 'You do not have permission to do this',
  CSRF_FAILED: 'The request could not be verified',
  STEP_UP_REQUIRED: 'Please confirm it is you',
  NOT_FOUND: 'Not found',
  VERSION_CONFLICT: 'Someone else changed this in the meantime',
  REVISION_CONFLICT: 'This answer was changed in another window',
  INVALID_STATE_TRANSITION: 'This action is not possible in the current state',
  GONE: 'This link or credential has expired',
  LOCKED: 'This is locked',
  RATE_LIMITED: 'Too many attempts',
  INTERNAL_ERROR: 'Something went wrong on our side',
  SERVICE_UNAVAILABLE: 'The service is temporarily unavailable',
};
