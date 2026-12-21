import { z } from 'zod';
import { permissionKeys } from '../authz/permissions';
import { institutionRoleKeys, platformRoleKeys } from '../authz/roles';
import { id, ianaTimeZone, institutionSlug, locale, utcTimestamp } from '../common';

export const permissionKeySchema = z.enum(permissionKeys as [string, ...string[]]);
export const grantScopeSchema = z.enum(['P', 'I', 'O', 'B', 'S', 'OWN']);
export const platformRoleKeySchema = z.enum(platformRoleKeys);
export const institutionRoleKeySchema = z.enum(institutionRoleKeys);

/** Effective permissions: permission key → granted scopes, broadest first. */
export const permissionGrants = z.partialRecord(
  permissionKeySchema,
  z.array(grantScopeSchema).min(1),
);

export const sessionAudience = z.enum(['MANAGEMENT', 'STUDENT']);
export type SessionAudience = z.infer<typeof sessionAudience>;

/** DATABASE_DESIGN.md 5.1 `users` (public fields only). */
export const userSummary = z.object({
  id,
  displayName: z.string().min(1).max(200),
  givenName: z.string().max(100).nullable(),
  familyName: z.string().max(100).nullable(),
  email: z.email().nullable(),
  username: z.string().max(100).nullable(),
  locale,
  mfaEnabled: z.boolean(),
});
export type UserSummary = z.infer<typeof userSummary>;

/** The signed-in session as the frontend may see it. The token itself never leaves the cookie. */
export const sessionInfo = z.object({
  audience: sessionAudience,
  user: userSummary,
  /** Synchronizer token for the X-CSRF-Token header (SECURITY_ARCHITECTURE.md 9.4). */
  csrfToken: z.string().min(20),
  mfaVerifiedAt: utcTimestamp.nullable(),
  idleExpiresAt: utcTimestamp,
  absoluteExpiresAt: utcTimestamp,
});
export type SessionInfo = z.infer<typeof sessionInfo>;

export const loginBody = z.strictObject({
  /** Email address or institution-issued username. */
  identifier: z.string().trim().min(1, 'Enter your email or username').max(254),
  password: z.string().min(1, 'Enter your password').max(128),
});
export type LoginBody = z.infer<typeof loginBody>;

export const loginResult = z.discriminatedUnion('status', [
  z.object({ status: z.literal('AUTHENTICATED'), session: sessionInfo }),
  z.object({
    status: z.literal('MFA_REQUIRED'),
    /** Opaque, single-use, valid for 5 minutes. */
    challengeId: z.string().min(20),
    methods: z.array(z.enum(['TOTP', 'RECOVERY_CODE'])).min(1),
  }),
]);
export type LoginResult = z.infer<typeof loginResult>;

export const mfaVerifyBody = z.strictObject({
  challengeId: z.string().min(20),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app'),
});
export type MfaVerifyBody = z.infer<typeof mfaVerifyBody>;

export const institutionCategory = z.enum([
  'SCHOOL',
  'COLLEGE',
  'UNIVERSITY',
  'TRAINING_CENTER',
  'OTHER',
]);
export const institutionStatus = z.enum([
  'PENDING',
  'UNDER_REVIEW',
  'APPROVED',
  'ACTIVE',
  'SUSPENDED',
  'REJECTED',
]);
export type InstitutionStatus = z.infer<typeof institutionStatus>;

/** DATABASE_DESIGN.md 5.3 `institutions` (fields a member may see). */
export const institutionSummary = z.object({
  id,
  slug: institutionSlug,
  displayName: z.string().min(1).max(200),
  legalName: z.string().min(1).max(300),
  category: institutionCategory,
  status: institutionStatus,
  countryCode: z.string().length(2),
  timeZone: ianaTimeZone,
  defaultLocale: locale,
});
export type InstitutionSummary = z.infer<typeof institutionSummary>;

export const membershipStatus = z.enum(['INVITED', 'ACTIVE', 'SUSPENDED', 'ENDED']);

export const membershipSummary = z.object({
  membershipId: id,
  status: membershipStatus,
  institution: institutionSummary,
  roles: z.array(institutionRoleKeySchema),
});
export type MembershipSummary = z.infer<typeof membershipSummary>;

/** GET /api/v1/me: who am I, which platform roles, which institutions (SYSTEM_ARCHITECTURE.md 13). */
export const meResponse = z.object({
  user: userSummary,
  platformRoles: z.array(platformRoleKeySchema),
  platformPermissions: permissionGrants,
  memberships: z.array(membershipSummary),
});
export type MeResponse = z.infer<typeof meResponse>;

/** GET /api/v1/institutions/{slug}/context: the institution and the caller's membership in it. */
export const institutionContext = z.object({
  institution: institutionSummary,
  membership: z.object({
    id,
    roles: z.array(institutionRoleKeySchema).min(1),
    permissions: permissionGrants,
  }),
});
export type InstitutionContext = z.infer<typeof institutionContext>;

export const institutionSlugParams = z.strictObject({ slug: institutionSlug });
