'use client';

import { PageSkeleton, NotFoundState, QueryErrorState } from '@/components/states';
import { PLATFORM_KEY, PortalShell } from '@/components/portal-shell';
import { platformNavigation } from '@/lib/navigation';
import { useMe } from '@/lib/queries';

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const nav = me.data ? platformNavigation(me.data.platformPermissions) : [];
  return (
    <PortalShell navItems={nav} currentKey={PLATFORM_KEY}>
      {me.isPending ? (
        <PageSkeleton />
      ) : me.isError ? (
        <QueryErrorState error={me.error} onRetry={() => void me.refetch()} />
      ) : me.data.platformRoles.length === 0 ? (
        <NotFoundState />
      ) : (
        children
      )}
    </PortalShell>
  );
}
