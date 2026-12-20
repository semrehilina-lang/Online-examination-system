import { permissionCatalogue, type PermissionKey } from './permissions';

/** System roles (ROLE_PERMISSION_MATRIX.md section 3.1). */
export const platformRoleKeys = ['SUPER_ADMIN', 'PLATFORM_SUPPORT'] as const;
export const institutionRoleKeys = [
  'INSTITUTION_ADMIN',
  'INSTITUTION_STAFF',
  'TEACHER',
  'EXAM_SUPERVISOR',
  'STUDENT',
] as const;

export type PlatformRoleKey = (typeof platformRoleKeys)[number];
export type InstitutionRoleKey = (typeof institutionRoleKeys)[number];
export type RoleKey = PlatformRoleKey | InstitutionRoleKey;

export const roleLabels: Record<RoleKey, string> = {
  SUPER_ADMIN: 'Super Admin',
  PLATFORM_SUPPORT: 'Platform Support',
  INSTITUTION_ADMIN: 'Institution Admin',
  INSTITUTION_STAFF: 'Institution Staff',
  TEACHER: 'Teacher',
  EXAM_SUPERVISOR: 'Exam Supervisor',
  STUDENT: 'Student',
};

/** Roles that must have a confirmed MFA factor (SECURITY_ARCHITECTURE.md 4.3). */
export const mfaRequiredRoles: readonly RoleKey[] = [
  'SUPER_ADMIN',
  'PLATFORM_SUPPORT',
  'INSTITUTION_ADMIN',
];

/**
 * Grant scopes (ROLE_PERMISSION_MATRIX.md section 5 legend):
 * P platform-wide, I institution-wide, O own teaching offerings, B visible question banks,
 * S supervised sittings, OWN the caller's own records.
 */
export type GrantScope = 'P' | 'I' | 'O' | 'B' | 'S' | 'OWN';

type Matrix<R extends string> = Record<R, Partial<Record<PermissionKey, GrantScope>>>;

const selfGrants = {
  'self.profile.manage': 'OWN',
  'self.exams.view': 'OWN',
  'self.exams.take': 'OWN',
  'self.results.view': 'OWN',
  'self.appeals.create': 'OWN',
} as const satisfies Partial<Record<PermissionKey, GrantScope>>;

/** Default matrix, section 5.1. Platform roles grant no institution permissions. */
export const platformMatrix: Matrix<PlatformRoleKey> = {
  SUPER_ADMIN: {
    'platform.institutions.view': 'P',
    'platform.applications.review': 'P',
    'platform.applications.decide': 'P',
    'platform.institutions.manage': 'P',
    'platform.plans.manage': 'P',
    'platform.subscriptions.manage': 'P',
    'platform.admins.manage': 'P',
    'platform.audit.view': 'P',
    'platform.analytics.view': 'P',
    'platform.support.request': 'P',
  },
  PLATFORM_SUPPORT: {
    'platform.institutions.view': 'P',
    'platform.audit.view': 'P',
    'platform.analytics.view': 'P',
    'platform.support.request': 'P',
  },
};

/** Default matrix, section 5.2. */
export const institutionMatrix: Matrix<InstitutionRoleKey> = {
  INSTITUTION_ADMIN: {
    'institution.profile.manage': 'I',
    'institution.users.view': 'I',
    'institution.users.manage': 'I',
    'institution.admins.manage': 'I',
    'institution.roles.manage': 'I',
    'institution.academic.view': 'I',
    'institution.academic.manage': 'I',
    'institution.enrollment.manage': 'I',
    'institution.teaching.manage': 'I',
    'institution.imports.run': 'I',
    'institution.subscription.view': 'I',
    'institution.support.approve': 'I',
    'candidates.manage': 'I',
    'question_banks.manage': 'I',
    'questions.view': 'I',
    'questions.manage': 'I',
    'exams.view': 'I',
    'exams.content.view': 'I',
    'exams.create': 'I',
    'exams.edit': 'I',
    'exams.publish': 'I',
    'exams.schedule': 'I',
    'exams.assign': 'I',
    'exams.credentials.manage': 'I',
    'exams.monitor': 'I',
    'exams.attempts.supervise': 'I',
    'exams.attempts.manage': 'I',
    'exams.incidents.review': 'I',
    'results.view': 'I',
    'results.grade': 'I',
    'results.adjust': 'I',
    'results.publish': 'I',
    'results.appeals.manage': 'I',
    'reports.view': 'I',
    'reports.export': 'I',
    'audit.view': 'I',
    ...selfGrants,
  },
  INSTITUTION_STAFF: {
    'institution.users.view': 'I',
    'institution.users.manage': 'I',
    'institution.academic.view': 'I',
    'institution.academic.manage': 'I',
    'institution.enrollment.manage': 'I',
    'institution.teaching.manage': 'I',
    'institution.imports.run': 'I',
    'candidates.manage': 'I',
    'exams.view': 'I',
    'exams.schedule': 'I',
    'exams.assign': 'I',
    'exams.credentials.manage': 'I',
    'exams.monitor': 'I',
    'exams.attempts.supervise': 'I',
    'exams.incidents.review': 'I',
    'results.view': 'I',
    'reports.view': 'I',
    'reports.export': 'I',
    ...selfGrants,
  },
  TEACHER: {
    'institution.users.view': 'O',
    'institution.academic.view': 'I',
    'candidates.manage': 'O',
    'question_banks.manage': 'B',
    'questions.view': 'B',
    'questions.manage': 'B',
    'exams.view': 'O',
    'exams.content.view': 'O',
    'exams.create': 'O',
    'exams.edit': 'O',
    'exams.publish': 'O',
    'exams.schedule': 'O',
    'exams.assign': 'O',
    'exams.credentials.manage': 'O',
    'exams.monitor': 'O',
    'exams.attempts.supervise': 'O',
    'exams.attempts.manage': 'O',
    'exams.incidents.review': 'O',
    'results.view': 'O',
    'results.grade': 'O',
    'results.adjust': 'O',
    'results.publish': 'O',
    'results.appeals.manage': 'O',
    'reports.view': 'O',
    'reports.export': 'O',
    ...selfGrants,
  },
  EXAM_SUPERVISOR: {
    'institution.users.view': 'S',
    'exams.view': 'S',
    'exams.monitor': 'S',
    'exams.attempts.supervise': 'S',
    'exams.incidents.review': 'S',
    ...selfGrants,
  },
  STUDENT: { ...selfGrants },
};

/** Breadth order used when several roles grant the same permission. */
const scopeBreadth: Record<GrantScope, number> = { P: 6, I: 5, O: 4, B: 3, S: 2, OWN: 1 };

export type EffectivePermissions = Partial<Record<PermissionKey, GrantScope[]>>;

/**
 * Union of the grants of all given roles (a user with several roles in one institution gets
 * the union; permissions never combine across institutions). Scopes are kept per permission,
 * broadest first, because a teacher's `O` and an admin's `I` are checked differently.
 */
export function effectivePermissions(roles: readonly RoleKey[]): EffectivePermissions {
  const result: EffectivePermissions = {};
  for (const role of roles) {
    const grants =
      role === 'SUPER_ADMIN' || role === 'PLATFORM_SUPPORT'
        ? platformMatrix[role]
        : institutionMatrix[role];
    for (const [key, scope] of Object.entries(grants) as [PermissionKey, GrantScope][]) {
      const list = result[key] ?? [];
      if (!list.includes(scope)) list.push(scope);
      list.sort((a, b) => scopeBreadth[b] - scopeBreadth[a]);
      result[key] = list;
    }
  }
  return result;
}

export interface PermissionRequirement {
  permission: PermissionKey;
  /** If given, at least one of these scopes must be granted. */
  scopes?: readonly GrantScope[];
}

export function hasPermission(
  effective: EffectivePermissions,
  requirement: PermissionKey | PermissionRequirement,
): boolean {
  const { permission, scopes } =
    typeof requirement === 'string' ? { permission: requirement, scopes: undefined } : requirement;
  const granted = effective[permission];
  if (!granted || granted.length === 0) return false;
  return scopes === undefined || granted.some((s) => scopes.includes(s));
}

export function isSensitive(key: PermissionKey): boolean {
  return permissionCatalogue.some((d) => d.key === key && d.sensitive);
}
