import type { InstitutionRoleKey, InstitutionSummary, PlatformRoleKey } from '@oes/contracts';

/**
 * Development seed (DATABASE_DESIGN.md section 13): two working institutions, one school and
 * one university, users for every role, and institutions in every lifecycle state for the
 * platform screens. Synthetic data only; example domains per RFC 2606.
 */

/** Every seeded account uses this password. Development only. */
export const DEV_PASSWORD = 'Classic-Exam-2026'; // gitleaks:allow public synthetic dev password, documented in README.md
/** The mock accepts this TOTP code for any enrolled account. Development only. */
export const DEV_TOTP_CODE = '246810';

/** Deterministic UUIDv7-shaped ids so URLs and tests stay stable. */
export function seedId(group: number, n: number): string {
  return `0193f2a0-${group.toString(16).padStart(4, '0')}-7000-8000-${n.toString(16).padStart(12, '0')}`;
}

export interface SeedUser {
  id: string;
  email: string | null;
  username: string | null;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  locale: string;
  status: 'ACTIVE' | 'DISABLED' | 'PENDING_SETUP';
  mfaEnabled: boolean;
  platformRoles: PlatformRoleKey[];
}

export interface SeedMembership {
  id: string;
  userId: string;
  institutionId: string;
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'ENDED';
  roles: InstitutionRoleKey[];
}

export interface Seed {
  institutions: InstitutionSummary[];
  users: SeedUser[];
  memberships: SeedMembership[];
}

const inst = (
  n: number,
  slug: string,
  displayName: string,
  legalName: string,
  category: InstitutionSummary['category'],
  status: InstitutionSummary['status'],
  countryCode: string,
  timeZone: string,
): InstitutionSummary => ({
  id: seedId(1, n),
  slug,
  displayName,
  legalName,
  category,
  status,
  countryCode,
  timeZone,
  defaultLocale: 'en',
});

export const institutionIds = {
  greenfield: seedId(1, 1),
  highland: seedId(1, 2),
  riverside: seedId(1, 3),
  lakeview: seedId(1, 4),
  summit: seedId(1, 5),
  northgate: seedId(1, 6),
  eastbrook: seedId(1, 7),
} as const;

const institutions: InstitutionSummary[] = [
  inst(
    1,
    'greenfield',
    'Greenfield Secondary School',
    'Greenfield Secondary School Trust',
    'SCHOOL',
    'ACTIVE',
    'KE',
    'Africa/Nairobi',
  ),
  inst(
    2,
    'highland',
    'Highland University',
    'Highland University',
    'UNIVERSITY',
    'ACTIVE',
    'UG',
    'Africa/Kampala',
  ),
  inst(
    3,
    'riverside',
    'Riverside College',
    'Riverside College of Applied Sciences',
    'COLLEGE',
    'UNDER_REVIEW',
    'TZ',
    'Africa/Dar_es_Salaam',
  ),
  inst(
    4,
    'lakeview',
    'Lakeview Academy',
    'Lakeview Academy Limited',
    'SCHOOL',
    'PENDING',
    'KE',
    'Africa/Nairobi',
  ),
  inst(
    5,
    'summit',
    'Summit Institute',
    'Summit Institute of Technology',
    'TRAINING_CENTER',
    'SUSPENDED',
    'RW',
    'Africa/Kigali',
  ),
  inst(
    6,
    'northgate',
    'Northgate Training Centre',
    'Northgate Training Centre',
    'TRAINING_CENTER',
    'REJECTED',
    'UG',
    'Africa/Kampala',
  ),
  inst(
    7,
    'eastbrook',
    'Eastbrook School',
    'Eastbrook School Foundation',
    'SCHOOL',
    'APPROVED',
    'TZ',
    'Africa/Dar_es_Salaam',
  ),
];

const user = (
  n: number,
  displayName: string,
  email: string | null,
  options: Partial<Omit<SeedUser, 'id' | 'displayName' | 'email'>> = {},
): SeedUser => {
  const [given, ...rest] = displayName.replace(/^Dr\.\s+/, '').split(' ');
  return {
    id: seedId(2, n),
    email,
    username: null,
    displayName,
    givenName: given ?? null,
    familyName: rest.join(' ') || null,
    locale: 'en',
    status: 'ACTIVE',
    mfaEnabled: false,
    platformRoles: [],
    ...options,
  };
};

export const userIds = {
  superAdmin: seedId(2, 1),
  support: seedId(2, 2),
  greenfieldAdmin: seedId(2, 10),
  greenfieldStaff: seedId(2, 11),
  greenfieldTeacher: seedId(2, 12),
  greenfieldSupervisor: seedId(2, 13),
  greenfieldStudent: seedId(2, 14),
  greenfieldYoungStudent: seedId(2, 15),
  highlandAdmin: seedId(2, 20),
  highlandStaff: seedId(2, 21),
  highlandLecturer: seedId(2, 22),
  highlandStudent: seedId(2, 23),
  multiInstitution: seedId(2, 30),
  summitAdmin: seedId(2, 40),
  disabledUser: seedId(2, 41),
} as const;

const users: SeedUser[] = [
  user(1, 'Grace Mwangi', 'superadmin@platform.example', {
    mfaEnabled: true,
    platformRoles: ['SUPER_ADMIN'],
  }),
  user(2, 'Daniel Otieno', 'support@platform.example', {
    mfaEnabled: true,
    platformRoles: ['PLATFORM_SUPPORT'],
  }),
  user(10, 'Ruth Achieng', 'admin@greenfield.example', { mfaEnabled: true }),
  user(11, 'Peter Kamau', 'registrar@greenfield.example'),
  user(12, 'Joseph Njoroge', 'j.njoroge@greenfield.example'),
  user(13, 'Mary Wanjiru', 'm.wanjiru@greenfield.example'),
  user(14, 'Brian Ochieng', 'brian.ochieng@greenfield.example'),
  // Institution-managed account without email (DATABASE_DESIGN.md 5.1).
  user(15, 'Faith Atieno', null, { username: 's-104233.greenfield' }),
  user(20, 'Samuel Bekele', 'admin@highland.example', { mfaEnabled: true }),
  user(21, 'Hana Tesfaye', 'exams.office@highland.example'),
  user(22, 'Dr. Sarah Kimani', 's.kimani@highland.example'),
  user(23, 'Abel Girma', 'abel.girma@highland.example'),
  // Teaches at both institutions and studies at Highland: tests the switcher and both portals.
  user(30, 'Esther Nakato', 'e.nakato@highland.example'),
  user(40, 'Moses Habimana', 'admin@summit.example', { mfaEnabled: true }),
  user(41, 'Lucy Wairimu', 'former.staff@greenfield.example', { status: 'DISABLED' }),
];

const membership = (
  n: number,
  userId: string,
  institutionId: string,
  roles: InstitutionRoleKey[],
  status: SeedMembership['status'] = 'ACTIVE',
): SeedMembership => ({ id: seedId(3, n), userId, institutionId, roles, status });

const memberships: SeedMembership[] = [
  membership(1, userIds.greenfieldAdmin, institutionIds.greenfield, ['INSTITUTION_ADMIN']),
  membership(2, userIds.greenfieldStaff, institutionIds.greenfield, ['INSTITUTION_STAFF']),
  membership(3, userIds.greenfieldTeacher, institutionIds.greenfield, ['TEACHER']),
  membership(4, userIds.greenfieldSupervisor, institutionIds.greenfield, ['EXAM_SUPERVISOR']),
  membership(5, userIds.greenfieldStudent, institutionIds.greenfield, ['STUDENT']),
  membership(6, userIds.greenfieldYoungStudent, institutionIds.greenfield, ['STUDENT']),
  membership(10, userIds.highlandAdmin, institutionIds.highland, ['INSTITUTION_ADMIN']),
  membership(11, userIds.highlandStaff, institutionIds.highland, ['INSTITUTION_STAFF']),
  membership(12, userIds.highlandLecturer, institutionIds.highland, ['TEACHER']),
  membership(13, userIds.highlandStudent, institutionIds.highland, ['STUDENT']),
  membership(20, userIds.multiInstitution, institutionIds.highland, ['TEACHER', 'STUDENT']),
  membership(21, userIds.multiInstitution, institutionIds.greenfield, ['TEACHER']),
  membership(22, userIds.multiInstitution, institutionIds.summit, ['TEACHER']),
  membership(30, userIds.summitAdmin, institutionIds.summit, ['INSTITUTION_ADMIN']),
  membership(31, userIds.disabledUser, institutionIds.greenfield, ['INSTITUTION_STAFF'], 'ENDED'),
];

/** A fresh, independent copy of the seed. */
export function createSeed(): Seed {
  return structuredClone({ institutions, users, memberships });
}
