/**
 * Permission catalogue. Must stay identical to ROLE_PERMISSION_MATRIX.md section 4;
 * `authz.test.ts` compares this file with the document.
 */
export type PermissionScope = 'PLATFORM' | 'INSTITUTION' | 'SELF';

export interface PermissionDefinition {
  key: string;
  scope: PermissionScope;
  description: string;
  /** Requires a step-up (MFA within the last 10 minutes). */
  sensitive: boolean;
}

const p = (
  key: string,
  scope: PermissionScope,
  description: string,
  sensitive = false,
): PermissionDefinition => ({ key, scope, description, sensitive });

export const permissionCatalogue = [
  // 4.1 Platform
  p(
    'platform.institutions.view',
    'PLATFORM',
    'List institutions, their status, plan and usage (no tenant data)',
  ),
  p(
    'platform.applications.review',
    'PLATFORM',
    'Open applications, view documents, start review, request information',
  ),
  p('platform.applications.decide', 'PLATFORM', 'Approve or reject an application', true),
  p(
    'platform.institutions.manage',
    'PLATFORM',
    'Activate, suspend, reactivate institutions; edit platform-level institution fields',
    true,
  ),
  p('platform.plans.manage', 'PLATFORM', 'Create and modify subscription plans', true),
  p(
    'platform.subscriptions.manage',
    'PLATFORM',
    'Assign plans, set overrides, change subscription status',
    true,
  ),
  p('platform.admins.manage', 'PLATFORM', 'Grant and revoke platform roles', true),
  p(
    'platform.audit.view',
    'PLATFORM',
    'Platform audit log (platform events and tenant lifecycle events)',
  ),
  p(
    'platform.analytics.view',
    'PLATFORM',
    'Aggregated platform analytics (no individual tenant records)',
  ),
  p('platform.support.request', 'PLATFORM', 'Request break-glass access to one institution', true),
  // 4.2 Institution
  p(
    'institution.profile.manage',
    'INSTITUTION',
    'Profile, logo, campuses, settings, domains, grading scales',
  ),
  p('institution.users.view', 'INSTITUTION', 'View members and profiles'),
  p(
    'institution.users.manage',
    'INSTITUTION',
    'Invite, import, suspend and end memberships; grant STUDENT, TEACHER, EXAM_SUPERVISOR',
  ),
  p(
    'institution.admins.manage',
    'INSTITUTION',
    'Grant and revoke INSTITUTION_ADMIN and INSTITUTION_STAFF',
    true,
  ),
  p('institution.roles.manage', 'INSTITUTION', 'Custom roles (Phase 6)', true),
  p(
    'institution.academic.view',
    'INSTITUTION',
    'View years, terms, units, programs, groups, courses, offerings',
  ),
  p('institution.academic.manage', 'INSTITUTION', 'Create and change academic structure'),
  p(
    'institution.enrollment.manage',
    'INSTITUTION',
    'Enrol and withdraw students, manage group membership',
  ),
  p('institution.teaching.manage', 'INSTITUTION', 'Assign teachers to offerings'),
  p('institution.imports.run', 'INSTITUTION', 'Run bulk imports'),
  p('institution.subscription.view', 'INSTITUTION', 'View plan, limits and usage'),
  p(
    'institution.support.approve',
    'INSTITUTION',
    'Approve a platform break-glass request for this institution',
    true,
  ),
  p('candidates.manage', 'INSTITUTION', 'Create, import, disable exam-only candidates'),
  p('question_banks.manage', 'INSTITUTION', 'Create banks, change visibility, archive'),
  p('questions.view', 'INSTITUTION', 'View questions and their answer keys in visible banks'),
  p('questions.manage', 'INSTITUTION', 'Create questions and new versions, archive questions'),
  p('exams.view', 'INSTITUTION', 'View exam metadata, schedules, assignment lists'),
  p('exams.content.view', 'INSTITUTION', 'View the questions and answer keys inside exams'),
  p('exams.create', 'INSTITUTION', 'Create exams and drafts'),
  p('exams.edit', 'INSTITUTION', 'Edit draft versions'),
  p('exams.publish', 'INSTITUTION', 'Publish a draft version; start a controlled revision'),
  p('exams.schedule', 'INSTITUTION', 'Create and change sittings'),
  p('exams.assign', 'INSTITUTION', 'Assign and revoke candidates'),
  p(
    'exams.credentials.manage',
    'INSTITUTION',
    'Generate, print, reissue and revoke individual credentials and access codes',
    true,
  ),
  p('exams.monitor', 'INSTITUTION', 'Live monitoring dashboard'),
  p(
    'exams.attempts.supervise',
    'INSTITUTION',
    'Pause and resume attempts, send warnings and messages',
  ),
  p(
    'exams.attempts.manage',
    'INSTITUTION',
    'Extend or reduce time, force submit, void attempts, allow an extra attempt',
    true,
  ),
  p(
    'exams.incidents.review',
    'INSTITUTION',
    'Review incidents, request explanations, dismiss or confirm',
  ),
  p('results.view', 'INSTITUTION', 'View attempts, answers, scores'),
  p('results.grade', 'INSTITUTION', 'Manual grading, apply grading corrections'),
  p('results.adjust', 'INSTITUTION', 'Grade adjustments and overrides', true),
  p('results.publish', 'INSTITUTION', 'Publish and withdraw results', true),
  p('results.appeals.manage', 'INSTITUTION', 'Decide appeals'),
  p('reports.view', 'INSTITUTION', 'View reports and analytics'),
  p('reports.export', 'INSTITUTION', 'Export reports and data (CSV, XLSX, PDF)'),
  p('audit.view', 'INSTITUTION', 'Institution audit log'),
  // 4.3 Self
  p('self.profile.manage', 'SELF', 'Own profile, password, MFA, sessions'),
  p('self.exams.view', 'SELF', 'Own assignments and schedules'),
  p('self.exams.take', 'SELF', 'Launch and take own assigned exams'),
  p('self.results.view', 'SELF', 'Own published results at the published visibility level'),
  p('self.appeals.create', 'SELF', 'Appeal own published results within the appeal window'),
] as const satisfies readonly PermissionDefinition[];

export type PermissionKey = (typeof permissionCatalogue)[number]['key'];

export const permissionKeys = permissionCatalogue.map((d) => d.key) as PermissionKey[];

const byKey = new Map<string, PermissionDefinition>(permissionCatalogue.map((d) => [d.key, d]));

export function getPermission(key: PermissionKey): PermissionDefinition {
  const definition = byKey.get(key);
  if (!definition) throw new Error(`Unknown permission ${key}`);
  return definition;
}

export function isPermissionKey(value: string): value is PermissionKey {
  return byKey.has(value);
}
