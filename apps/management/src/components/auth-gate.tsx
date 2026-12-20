'use client';

import { isApiError } from '@oes/contracts/client';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { useSession } from '@/lib/queries';
import { PageSkeleton, QueryErrorState } from './states';

/** Renders children only with a valid management session; otherwise sends the user to sign in. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const signedOut = isApiError(session.error) && session.error.code === 'UNAUTHENTICATED';

  React.useEffect(() => {
    if (signedOut) {
      const next = pathname && pathname !== '/' ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${next}`);
    }
  }, [signedOut, pathname, router]);

  if (session.isSuccess) return <>{children}</>;
  return (
    <main id="main-content" className="mx-auto w-full max-w-5xl p-6">
      {session.isError && !signedOut ? (
        <QueryErrorState error={session.error} onRetry={() => void session.refetch()} />
      ) : (
        <PageSkeleton label="Checking your session" />
      )}
    </main>
  );
}
