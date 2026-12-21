import type { LucideIcon } from 'lucide-react';

/** One entry of an app's navigation catalogue. */
export interface NavItem<Requirement = unknown> {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** Shown when `can(requirement)` is true. Undefined means "always shown to signed-in users". */
  requires?: Requirement;
  /** Exact match for the active state (for home items whose href prefixes every other item). */
  exact?: boolean;
}

/**
 * Builds a role's navigation from its effective permissions (ROLE_PERMISSION_MATRIX.md section 9).
 * Hiding an item is a convenience; the API authorizes every request regardless.
 */
export function filterNavigation<R>(
  items: NavItem<R>[],
  can: (requirement: R) => boolean,
): NavItem<R>[] {
  return items.filter((item) => item.requires === undefined || can(item.requires));
}

/** Whether `pathname` is inside the item's section. */
export function isNavItemActive(item: Pick<NavItem, 'href' | 'exact'>, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
