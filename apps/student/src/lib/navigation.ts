import { type EffectivePermissions, hasPermission, type PermissionKey } from '@oes/contracts';
import { filterNavigation, type NavItem } from '@oes/ui';
import { Bell, ClipboardList, Home, type LucideIcon, Trophy, UserRound } from 'lucide-react';

export interface StudentSection extends NavItem<PermissionKey> {
  segment: string;
  summary: string;
  stage: 'F5' | 'F6' | 'F2';
}

interface SectionDef {
  key: string;
  label: string;
  segment: string;
  icon: LucideIcon;
  requires?: PermissionKey;
  summary: string;
  stage: StudentSection['stage'];
}

/** Student Portal navigation (ROLE_PERMISSION_MATRIX.md section 9). */
const sections: SectionDef[] = [
  {
    key: 'home',
    label: 'Home',
    segment: '',
    icon: Home,
    requires: 'self.exams.view',
    summary: 'Your upcoming exams.',
    stage: 'F5',
  },
  {
    key: 'exams',
    label: 'My Exams',
    segment: 'exams',
    icon: ClipboardList,
    requires: 'self.exams.view',
    summary: 'Every exam assigned to you, past and upcoming.',
    stage: 'F5',
  },
  {
    key: 'results',
    label: 'Results',
    segment: 'results',
    icon: Trophy,
    requires: 'self.results.view',
    summary: 'Your published results and receipts.',
    stage: 'F5',
  },
  // Notifications are personal and need no permission beyond being signed in.
  {
    key: 'notifications',
    label: 'Notifications',
    segment: 'notifications',
    icon: Bell,
    summary: 'Messages about your exams and results.',
    stage: 'F6',
  },
  {
    key: 'profile',
    label: 'Profile',
    segment: 'profile',
    icon: UserRound,
    requires: 'self.profile.manage',
    summary: 'Your details, password and sessions.',
    stage: 'F2',
  },
];

export function studentNavigation(
  slug: string,
  permissions: EffectivePermissions,
): StudentSection[] {
  const items = sections.map<StudentSection>((d) => ({
    ...d,
    href: d.segment ? `/i/${slug}/${d.segment}` : `/i/${slug}`,
    exact: d.segment === '',
  }));
  return filterNavigation(items, (r) => hasPermission(permissions, r)) as StudentSection[];
}

export function findSection(
  items: StudentSection[],
  segments: string[],
): StudentSection | undefined {
  const path = segments.join('/');
  return items.find((item) => item.segment === path);
}
