'use client';

import { roleLabels, type MeResponse } from '@oes/contracts';
import { toast } from '@oes/ui';
import { type ContextOption, ContextSwitcher, ManagementShell, UserMenu } from '@oes/ui/shells';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { useMe, useSignOut } from '@/lib/queries';
import type { SectionItem } from '@/lib/navigation';

export const PLATFORM_KEY = 'platform';
export const LAST_INSTITUTION_KEY = 'oes-last-institution';

const statusReason: Record<string, string> = {
  PENDING: 'Unavailable: the application is pending',
  UNDER_REVIEW: 'Unavailable: the application is under review',
  APPROVED: 'Unavailable: not activated yet',
  SUSPENDED: 'Unavailable: the institution is suspended',
  REJECTED: 'Unavailable: the application was rejected',
};

/** Switcher entries: platform administration (if any platform role) and every membership. */
export function contextOptions(me: MeResponse): ContextOption[] {
  const options: ContextOption[] = [];
  if (me.platformRoles.length > 0) {
    options.push({
      key: PLATFORM_KEY,
      label: 'Platform administration',
      description: me.platformRoles.map((r) => roleLabels[r]).join(', '),
    });
  }
  for (const m of me.memberships) {
    options.push({
      key: m.institution.slug,
      label: m.institution.displayName,
      description: m.roles.map((r) => roleLabels[r]).join(', '),
      disabledReason:
        m.institution.status === 'ACTIVE' ? undefined : statusReason[m.institution.status],
    });
  }
  return options;
}

export function PortalShell({
  navItems,
  currentKey,
  children,
}: {
  navItems: SectionItem[];
  currentKey: string;
  children: React.ReactNode;
}) {
  const me = useMe();
  const signOut = useSignOut();
  const router = useRouter();
  const options = me.data ? contextOptions(me.data) : [];
  const user = me.data?.user;

  return (
    <ManagementShell
      navItems={navItems}
      contextSwitcher={
        options.length > 1 ? (
          <ContextSwitcher
            tone="sidebar"
            options={options}
            currentKey={currentKey}
            onSelect={(key) => {
              if (key === PLATFORM_KEY) {
                router.push('/platform');
              } else {
                window.localStorage.setItem(LAST_INSTITUTION_KEY, key);
                router.push(`/i/${key}`);
              }
            }}
          />
        ) : options[0] ? (
          <p className="rounded-control border border-sidebar-hover px-3 py-2 text-sm text-sidebar-foreground">
            <span className="block truncate font-medium">{options[0].label}</span>
            <span className="block truncate text-xs text-sidebar-muted">
              {options[0].description}
            </span>
          </p>
        ) : null
      }
      userMenu={
        <UserMenu
          name={user?.displayName ?? 'Account'}
          detail={user?.email ?? user?.username ?? undefined}
          onSignOut={() =>
            signOut.mutate(undefined, {
              onSettled: () => {
                toast.success('Signed out');
                router.replace('/login');
              },
            })
          }
        />
      }
    >
      {children}
    </ManagementShell>
  );
}
