import {
  type EffectivePermissions,
  hasPermission,
  type PermissionKey,
  type PermissionRequirement,
} from '@oes/contracts';
import { filterNavigation, type NavItem } from '@oes/ui';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  CalendarClock,
  ClipboardCheck,
  CreditCard,
  FileText,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Library,
  LifeBuoy,
  type LucideIcon,
  Network,
  PenLine,
  ScrollText,
  Settings,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';

/** A requirement is met when any of its alternatives is granted. */
export type NavRequirement = PermissionKey | PermissionRequirement | PermissionRequirement[];

export interface SectionItem extends NavItem<NavRequirement> {
  /** Path below the context root ('' for the home page). */
  segment: string;
  /** What the section does, shown on home cards. */
  summary: string;
  /** Frontend stage that builds the section (IMPLEMENTATION_ROADMAP.md section 11). */
  stage: 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6';
}

interface SectionDef {
  key: string;
  label: string;
  segment: string;
  icon: LucideIcon;
  requires: NavRequirement;
  summary: string;
  stage: SectionItem['stage'];
}

export function meets(permissions: EffectivePermissions, requirement: NavRequirement): boolean {
  const alternatives = Array.isArray(requirement) ? requirement : [requirement];
  return alternatives.some((r) => hasPermission(permissions, r));
}

/** Platform navigation (ROLE_PERMISSION_MATRIX.md section 9, built from permissions). */
const platformSections: SectionDef[] = [
  {
    key: 'overview',
    label: 'Overview',
    segment: '',
    icon: LayoutDashboard,
    requires: 'platform.institutions.view',
    summary: 'Institutions, applications and activity at a glance.',
    stage: 'F2',
  },
  {
    key: 'applications',
    label: 'Applications',
    segment: 'applications',
    icon: Inbox,
    requires: 'platform.applications.review',
    summary: 'Review institution applications and decide on them.',
    stage: 'F2',
  },
  {
    key: 'institutions',
    label: 'Institutions',
    segment: 'institutions',
    icon: Building2,
    requires: 'platform.institutions.view',
    summary: 'Every institution, its status and its lifecycle actions.',
    stage: 'F2',
  },
  {
    key: 'plans',
    label: 'Plans',
    segment: 'plans',
    icon: FileText,
    requires: 'platform.plans.manage',
    summary: 'Subscription plans and their limits.',
    stage: 'F2',
  },
  {
    key: 'subscriptions',
    label: 'Subscriptions',
    segment: 'subscriptions',
    icon: CreditCard,
    requires: 'platform.subscriptions.manage',
    summary: 'Institution subscriptions and renewals.',
    stage: 'F2',
  },
  {
    key: 'admins',
    label: 'Platform Admins',
    segment: 'admins',
    icon: ShieldCheck,
    requires: 'platform.admins.manage',
    summary: 'Super Admins and Platform Support staff.',
    stage: 'F2',
  },
  {
    key: 'support',
    label: 'Support Requests',
    segment: 'support',
    icon: LifeBuoy,
    requires: 'platform.support.request',
    summary: 'Time-limited support access requests to institutions.',
    stage: 'F2',
  },
  {
    key: 'audit',
    label: 'Audit',
    segment: 'audit',
    icon: ScrollText,
    requires: 'platform.audit.view',
    summary: 'The platform audit log.',
    stage: 'F2',
  },
  {
    key: 'analytics',
    label: 'Analytics',
    segment: 'analytics',
    icon: BarChart3,
    requires: 'platform.analytics.view',
    summary: 'Usage across the platform.',
    stage: 'F6',
  },
];

/** Institution navigation (ROLE_PERMISSION_MATRIX.md section 9, built from permissions). */
const institutionSections: SectionDef[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    segment: '',
    icon: LayoutDashboard,
    requires: 'institution.academic.manage',
    summary: 'The institution at a glance.',
    stage: 'F2',
  },
  {
    key: 'my-courses',
    label: 'My Courses',
    segment: 'my-courses',
    icon: BookOpen,
    requires: { permission: 'exams.view', scopes: ['O'] },
    summary: 'The course offerings you teach.',
    stage: 'F3',
  },
  {
    key: 'sittings',
    label: "Today's Sittings",
    segment: 'sittings',
    icon: CalendarClock,
    requires: { permission: 'exams.monitor', scopes: ['S'] },
    summary: 'The sittings you supervise today.',
    stage: 'F6',
  },
  {
    key: 'people',
    label: 'People',
    segment: 'people',
    icon: Users,
    requires: 'institution.users.manage',
    summary: 'Staff, teachers and students, invitations and imports.',
    stage: 'F3',
  },
  {
    key: 'academic',
    label: 'Academic Structure',
    segment: 'academic',
    icon: Network,
    requires: 'institution.academic.manage',
    summary: 'Organizational units, academic years and terms.',
    stage: 'F3',
  },
  {
    key: 'courses',
    label: 'Courses & Offerings',
    segment: 'courses',
    icon: GraduationCap,
    requires: 'institution.academic.manage',
    summary: 'Courses, offerings, enrollments and teaching assignments.',
    stage: 'F3',
  },
  {
    key: 'question-banks',
    label: 'Question Banks',
    segment: 'question-banks',
    icon: Library,
    requires: 'question_banks.manage',
    summary: 'Question banks, topics and questions.',
    stage: 'F4',
  },
  {
    key: 'exams',
    label: 'Exams',
    segment: 'exams',
    icon: ClipboardCheck,
    requires: [{ permission: 'exams.view', scopes: ['I', 'O'] }],
    summary: 'Build, schedule and distribute exams.',
    stage: 'F4',
  },
  {
    key: 'monitoring',
    label: 'Monitoring',
    segment: 'monitoring',
    icon: Activity,
    requires: 'exams.monitor',
    summary: 'Live sittings, incidents and supervisor actions.',
    stage: 'F6',
  },
  {
    key: 'grading',
    label: 'Grading',
    segment: 'grading',
    icon: PenLine,
    requires: { permission: 'results.grade', scopes: ['O'] },
    summary: 'Mark answers that need a person.',
    stage: 'F6',
  },
  {
    key: 'results',
    label: 'Results',
    segment: 'results',
    icon: Trophy,
    requires: 'results.view',
    summary: 'Results, publication and appeals.',
    stage: 'F6',
  },
  {
    key: 'reports',
    label: 'Reports',
    segment: 'reports',
    icon: BarChart3,
    requires: 'reports.view',
    summary: 'Reports, analytics and exports.',
    stage: 'F6',
  },
  {
    key: 'audit',
    label: 'Audit',
    segment: 'audit',
    icon: ScrollText,
    requires: 'audit.view',
    summary: 'The institution audit log.',
    stage: 'F2',
  },
  {
    key: 'settings',
    label: 'Settings',
    segment: 'settings',
    icon: Settings,
    requires: 'institution.profile.manage',
    summary: 'Profile, branding, campuses and policies.',
    stage: 'F2',
  },
  {
    key: 'subscription',
    label: 'Subscription',
    segment: 'subscription',
    icon: CreditCard,
    requires: 'institution.subscription.view',
    summary: 'Your plan and its usage.',
    stage: 'F2',
  },
];

function build(defs: SectionDef[], root: string, permissions: EffectivePermissions): SectionItem[] {
  const items = defs.map<SectionItem>((d) => ({
    ...d,
    href: d.segment ? `${root}/${d.segment}` : root,
    exact: d.segment === '',
  }));
  return filterNavigation(items, (r) => meets(permissions, r)) as SectionItem[];
}

export function platformNavigation(permissions: EffectivePermissions): SectionItem[] {
  return build(platformSections, '/platform', permissions);
}

export function institutionNavigation(
  slug: string,
  permissions: EffectivePermissions,
): SectionItem[] {
  return build(institutionSections, `/i/${slug}`, permissions);
}

/** The permitted section for a path below the context root, or undefined (shown as 404). */
export function findSection(items: SectionItem[], segments: string[]): SectionItem | undefined {
  const path = segments.join('/');
  return items.find((item) => item.segment === path);
}
