'use client';

import { Button, EmptyState } from '@oes/ui';
import { Building2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { LAST_INSTITUTION_KEY } from '@/components/portal-shell';
import { PageSkeleton, QueryErrorState } from '@/components/states';
import { useMe, useSignOut } from '@/lib/queries';

/** Sends the user to their home: platform administration, or their (last used) institution. */
export default function HomeRedirect() {
  const me = useMe();
  const router = useRouter();
  const signOut = useSignOut();

  const target = React.useMemo(() => {
    if (!me.data) return undefined;
    if (me.data.platformRoles.length > 0) return '/platform';
    const usable = me.data.memberships.filter((m) => m.institution.status === 'ACTIVE');
    const last =
      typeof window === 'undefined' ? null : window.localStorage.getItem(LAST_INSTITUTION_KEY);
    const chosen = usable.find((m) => m.institution.slug === last) ?? usable[0];
    return chosen ? `/i/${chosen.institution.slug}` : null;
  }, [me.data]);

  React.useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  return (
    <main id="main-content" className="mx-auto w-full max-w-3xl p-6">
      {me.isError ? (
        <QueryErrorState error={me.error} onRetry={() => void me.refetch()} />
      ) : target === null ? (
        <EmptyState
          icon={Building2}
          title="No institution is available"
          description="Your institutions are not active at the moment. Contact your institution's administrator."
          action={
            <Button
              variant="secondary"
              onClick={() =>
                signOut.mutate(undefined, { onSettled: () => router.replace('/login') })
              }
            >
              Sign out
            </Button>
          }
        />
      ) : (
        <PageSkeleton label="Opening your portal" />
      )}
    </main>
  );
}
