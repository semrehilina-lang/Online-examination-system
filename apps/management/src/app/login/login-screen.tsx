'use client';

import { LogoMark, ThemeSwitcher, Wordmark } from '@oes/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { LoginForm } from '@/components/login-form';
import { queryKeys, safeNextPath, useSession } from '@/lib/queries';
import { DevAccountsSlot } from '@/mocks/dev-accounts-slot';

const DevPanel = DevAccountsSlot;

export function LoginScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const next = safeNextPath(searchParams.get('next'));
  const session = useSession();

  // Already signed in: go straight on.
  React.useEffect(() => {
    if (session.isSuccess) router.replace(next);
  }, [session.isSuccess, router, next]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <LogoMark className="text-primary" />
          <Wordmark subtitle="Management Portal" />
        </div>
        <ThemeSwitcher />
      </header>
      <main id="main-content" className="flex flex-1 items-start justify-center px-4 py-8 sm:py-16">
        <div className="flex w-full max-w-md flex-col gap-6">
          <div className="flex flex-col gap-1 text-center">
            <h1 className="text-3xl">Welcome back</h1>
            <p className="text-muted-foreground">
              Sign in to manage your institution’s examinations.
            </p>
          </div>
          <div className="rounded-card border border-border bg-surface p-6">
            <LoginForm
              onSignedIn={(info) => {
                queryClient.setQueryData(queryKeys.session, info);
                void queryClient.invalidateQueries({ queryKey: queryKeys.me });
                router.replace(next);
              }}
              devPanel={DevPanel ? (fill) => <DevPanel onUse={fill} /> : undefined}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
