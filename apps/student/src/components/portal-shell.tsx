'use client';

import { type MeResponse } from '@oes/contracts';
import { toast } from '@oes/ui';
import { type ContextOption, ContextSwitcher, StudentShell, UserMenu } from '@oes/ui/shells';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import type { StudentSection } from '@/lib/navigation';
import { useMe, useSignOut } from '@/lib/queries';

export const LAST_INSTITUTION_KEY = 'oes-last-institution';

/** One entry per institution where the user is a student. */
export function contextOptions(me: MeResponse): ContextOption[] {
  return me.memberships.map((m) => ({
    key: m.institution.slug,
    label: m.institution.displayName,
    disabledReason: m.institution.status === 'ACTIVE' ? undefined : 'Unavailable at the moment',
  }));
}

export function PortalShell({
  navItems,
  currentKey,
  children,
}: {
  navItems: StudentSection[];
  currentKey: string;
  children: React.ReactNode;
}) {
  const me = useMe();
  const signOut = useSignOut();
  const router = useRouter();
  const options = me.data ? contextOptions(me.data) : [];
  const user = me.data?.user;
  return (
    <StudentShell
      navItems={navItems}
      contextSwitcher={
        options.length > 1 ? (
          <ContextSwitcher
            className="max-w-64"
            options={options}
            currentKey={currentKey}
            onSelect={(key) => {
              window.localStorage.setItem(LAST_INSTITUTION_KEY, key);
              router.push(`/i/${key}`);
            }}
          />
        ) : undefined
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
    </StudentShell>
  );
}
