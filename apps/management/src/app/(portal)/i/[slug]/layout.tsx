'use client';

import { isApiError } from '@oes/contracts/client';
import { use } from 'react';
import * as React from 'react';
import { InstitutionContextProvider } from '@/components/institution-context';
import { LAST_INSTITUTION_KEY, PortalShell } from '@/components/portal-shell';
import { NotFoundState, PageSkeleton, QueryErrorState } from '@/components/states';
import { institutionNavigation } from '@/lib/navigation';
import { useInstitutionContext } from '@/lib/queries';

export default function InstitutionLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const context = useInstitutionContext(slug);
  const nav = context.data ? institutionNavigation(slug, context.data.membership.permissions) : [];

  React.useEffect(() => {
    if (context.data) window.localStorage.setItem(LAST_INSTITUTION_KEY, slug);
  }, [context.data, slug]);

  return (
    <PortalShell navItems={nav} currentKey={slug}>
      {context.isPending ? (
        <PageSkeleton />
      ) : context.isError ? (
        isApiError(context.error) && context.error.code === 'NOT_FOUND' ? (
          <NotFoundState />
        ) : (
          <QueryErrorState error={context.error} onRetry={() => void context.refetch()} />
        )
      ) : (
        <InstitutionContextProvider value={context.data}>{children}</InstitutionContextProvider>
      )}
    </PortalShell>
  );
}
