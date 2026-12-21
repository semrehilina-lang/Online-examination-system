'use client';

import { isApiError } from '@oes/contracts/client';
import { Button, EmptyState, ErrorState, LoadingRegion, Skeleton } from '@oes/ui';
import { SearchX } from 'lucide-react';
import Link from 'next/link';

/** Full-page skeleton while the session or context loads. */
export function PageSkeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <LoadingRegion label={label} className="flex flex-col gap-4">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-5 w-96 max-w-full" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
    </LoadingRegion>
  );
}

export function NotFoundState({ homeHref = '/' }: { homeHref?: string }) {
  return (
    <EmptyState
      icon={SearchX}
      title="Page not found"
      description="This page does not exist, or you do not have access to it."
      action={
        <Button asChild variant="secondary">
          <Link href={homeHref}>Go to your home page</Link>
        </Button>
      }
    />
  );
}

/** Plain-language error with a retry. */
export function QueryErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const message = isApiError(error)
    ? (error.problem.detail ?? error.problem.title)
    : 'Something went wrong. Try again.';
  return (
    <ErrorState
      message={message}
      requestId={isApiError(error) ? error.problem.requestId : undefined}
      onRetry={onRetry}
    />
  );
}
