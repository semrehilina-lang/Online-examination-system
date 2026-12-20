import {
  effectivePermissions,
  endpoints,
  type InstitutionRoleKey,
  type MembershipSummary,
  type SessionAudience,
  type SessionInfo,
  type UserSummary,
} from '@oes/contracts';
import type { HttpHandler } from 'msw';
import { type MockContext, MockProblem, route, sessionLifetimes, signedIn } from '../http';
import { DEV_PASSWORD, DEV_TOTP_CODE, type SeedMembership, type SeedUser } from '../seed';
import { type MockDb, type MockSession, randomToken } from '../state';

const { identity } = endpoints;

/** SECURITY_ARCHITECTURE.md 9.6: 5 failures per account per 15 minutes. */
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_FAILURES = 5;
const MFA_CHALLENGE_MS = 5 * 60_000;
const MFA_MAX_FAILURES = 5;

export function toUserSummary(user: SeedUser): UserSummary {
  return {
    id: user.id,
    displayName: user.displayName,
    givenName: user.givenName,
    familyName: user.familyName,
    email: user.email,
    username: user.username,
    locale: user.locale,
    mfaEnabled: user.mfaEnabled,
  };
}

/**
 * Roles a membership exposes to a portal. A session is bound to its audience
 * (SECURITY_ARCHITECTURE.md 4.2): the Student Portal acts only with the Student role and the
 * Management Portal only with the staff roles, even for a user who holds both.
 */
export function portalRoles(
  roles: readonly InstitutionRoleKey[],
  audience: SessionAudience,
): InstitutionRoleKey[] {
  return audience === 'STUDENT'
    ? roles.filter((r) => r === 'STUDENT')
    : roles.filter((r) => r !== 'STUDENT');
}

/** Memberships that let the user work in an institution through this portal right now. */
function usableMemberships(
  db: MockDb,
  userId: string,
  audience: SessionAudience,
): SeedMembership[] {
  return db.memberships.filter((m) => {
    if (m.userId !== userId || m.status !== 'ACTIVE') return false;
    const institution = db.institutions.find((i) => i.id === m.institutionId);
    return institution?.status === 'ACTIVE' && portalRoles(m.roles, audience).length > 0;
  });
}

function canUsePortal(db: MockDb, user: SeedUser, audience: SessionAudience): boolean {
  if (audience === 'MANAGEMENT' && user.platformRoles.length > 0) return true;
  return usableMemberships(db, user.id, audience).length > 0;
}

function sessionInfo(session: MockSession, user: SeedUser): SessionInfo {
  const limits = sessionLifetimes[session.audience];
  const idle = Date.parse(session.lastSeenAt) + limits.idle;
  const absolute = Date.parse(session.createdAt) + limits.absolute;
  return {
    audience: session.audience,
    user: toUserSummary(user),
    csrfToken: session.csrfToken,
    mfaVerifiedAt: session.mfaVerifiedAt,
    idleExpiresAt: new Date(Math.min(idle, absolute)).toISOString(),
    absoluteExpiresAt: new Date(absolute).toISOString(),
  };
}

/** Issues a new session (and "cookie"), replacing any earlier one of this origin (no fixation). */
function startSession(
  db: MockDb,
  ctx: MockContext,
  user: SeedUser,
  mfaVerified: boolean,
): MockSession {
  const now = ctx.now().toISOString();
  db.sessions = db.sessions.filter((s) => s.id !== db.cookie);
  const session: MockSession = {
    id: randomToken(),
    audience: ctx.audience,
    userId: user.id,
    csrfToken: randomToken(),
    mfaVerifiedAt: mfaVerified ? now : null,
    createdAt: now,
    lastSeenAt: now,
  };
  db.sessions.push(session);
  db.cookie = session.id;
  return session;
}

export function identityHandlers(ctx: MockContext): HttpHandler[] {
  return [
    route(ctx, identity.login, ({ body, db }) => {
      const key = body.identifier.trim().toLowerCase();
      const now = ctx.now().getTime();
      const recent = (db.loginFailures[key] ?? []).filter((t) => now - t < LOGIN_WINDOW_MS);
      db.loginFailures[key] = recent;
      if (recent.length >= LOGIN_MAX_FAILURES) {
        const retryAfter = Math.ceil((recent[0]! + LOGIN_WINDOW_MS - now) / 1000);
        throw new MockProblem(
          'RATE_LIMITED',
          'Too many failed sign-in attempts. Wait a few minutes and try again.',
          undefined,
          { 'Retry-After': String(retryAfter) },
        );
      }

      const user = db.users.find((u) => u.email === key || u.username === key);
      // Same answer for an unknown account and a wrong password (T27, no enumeration).
      if (!user || body.password !== DEV_PASSWORD) {
        recent.push(now);
        throw new MockProblem('INVALID_CREDENTIALS', 'Check your email or username and password.');
      }
      delete db.loginFailures[key];
      if (user.status !== 'ACTIVE') throw new MockProblem('ACCOUNT_DISABLED');
      if (!canUsePortal(db, user, ctx.audience)) {
        throw new MockProblem(
          'PORTAL_NOT_AVAILABLE',
          ctx.audience === 'STUDENT'
            ? 'This account has no student place at an active institution. Staff sign in at the Management Portal.'
            : 'This account has no staff role at an active institution. Students sign in at the Student Portal.',
        );
      }

      if (user.mfaEnabled) {
        const challenge = {
          id: randomToken(),
          userId: user.id,
          audience: ctx.audience,
          expiresAt: new Date(now + MFA_CHALLENGE_MS).toISOString(),
          failures: 0,
        };
        db.challenges = db.challenges.filter((c) => Date.parse(c.expiresAt) > now);
        db.challenges.push(challenge);
        return {
          status: 'MFA_REQUIRED' as const,
          challengeId: challenge.id,
          methods: ['TOTP' as const],
        };
      }
      return {
        status: 'AUTHENTICATED' as const,
        session: sessionInfo(startSession(db, ctx, user, false), user),
      };
    }),

    route(ctx, identity.verifyMfa, ({ body, db }) => {
      const now = ctx.now().getTime();
      const challenge = db.challenges.find((c) => c.id === body.challengeId);
      if (
        !challenge ||
        challenge.audience !== ctx.audience ||
        Date.parse(challenge.expiresAt) <= now
      ) {
        throw new MockProblem(
          'MFA_CHALLENGE_EXPIRED',
          'Sign in again to get a new verification step.',
        );
      }
      if (body.code !== DEV_TOTP_CODE) {
        challenge.failures += 1;
        if (challenge.failures >= MFA_MAX_FAILURES) {
          db.challenges = db.challenges.filter((c) => c.id !== challenge.id);
          throw new MockProblem('RATE_LIMITED', 'Too many wrong codes. Sign in again.');
        }
        throw new MockProblem(
          'MFA_INVALID',
          'Check the code in your authenticator app and try again.',
        );
      }
      db.challenges = db.challenges.filter((c) => c.id !== challenge.id);
      const user = db.users.find((u) => u.id === challenge.userId);
      if (!user || user.status !== 'ACTIVE') throw new MockProblem('ACCOUNT_DISABLED');
      return sessionInfo(startSession(db, ctx, user, true), user);
    }),

    route(ctx, identity.session, (args) => {
      const { session, user } = signedIn(args);
      return sessionInfo(session, user);
    }),

    route(ctx, identity.logout, (args) => {
      const { db } = args;
      const { session } = signedIn(args);
      db.sessions = db.sessions.filter((s) => s.id !== session.id);
      db.cookie = null;
      return undefined;
    }),

    route(ctx, identity.me, (args) => {
      const { db } = args;
      const { session, user } = signedIn(args);
      const platformRoles = session.audience === 'MANAGEMENT' ? user.platformRoles : [];
      const memberships: MembershipSummary[] = [];
      for (const m of db.memberships) {
        if (m.userId !== user.id || m.status !== 'ACTIVE') continue;
        const roles = portalRoles(m.roles, session.audience);
        const institution = db.institutions.find((i) => i.id === m.institutionId);
        // Memberships of suspended institutions stay listed so the switcher can explain them.
        if (!institution || roles.length === 0) continue;
        memberships.push({ membershipId: m.id, status: m.status, institution, roles });
      }
      memberships.sort((a, b) =>
        a.institution.displayName.localeCompare(b.institution.displayName),
      );
      return {
        user: toUserSummary(user),
        platformRoles,
        platformPermissions: effectivePermissions(platformRoles),
        memberships,
      };
    }),

    route(ctx, identity.institutionContext, (args) => {
      const { db, params } = args;
      const { session, user } = signedIn(args);
      // Any failure is a 404 so other tenants cannot be discovered (AGENTS.md).
      const institution = db.institutions.find((i) => i.slug === params.slug);
      if (!institution || institution.status !== 'ACTIVE') throw new MockProblem('NOT_FOUND');
      const membership = usableMemberships(db, user.id, session.audience).find(
        (m) => m.institutionId === institution.id,
      );
      if (!membership) throw new MockProblem('NOT_FOUND');
      const roles = portalRoles(membership.roles, session.audience);
      return {
        institution,
        membership: { id: membership.id, roles, permissions: effectivePermissions(roles) },
      };
    }),
  ];
}
