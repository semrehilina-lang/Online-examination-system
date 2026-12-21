'use client';

import { endpoints } from '@oes/contracts';
import { isApiError } from '@oes/contracts/client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from './api';

const { identity } = endpoints;

export const queryKeys = {
  session: ['session'] as const,
  me: ['me'] as const,
  institutionContext: (slug: string) => ['institution-context', slug] as const,
};

/** Client errors (4xx) are answers, not glitches: never retry them. Retry other failures once. */
export function retryUnlessClientError(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && error.status < 500) return false;
  return failureCount < 1;
}

export function useSession() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.session,
    queryFn: ({ signal }) => api.request(identity.session, {}, { signal }),
    staleTime: 60_000,
  });
}

export function useMe(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => api.request(identity.me, {}, { signal }),
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function useInstitutionContext(slug: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.institutionContext(slug),
    queryFn: ({ signal }) =>
      api.request(identity.institutionContext, { params: { slug } }, { signal }),
    staleTime: 5 * 60_000,
  });
}

export function useSignOut() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.request(identity.logout, {}),
    // Signed out on the server or already expired: either way the local state goes.
    onSettled: () => {
      api.setCsrfToken(undefined);
      queryClient.clear();
    },
  });
}

/** Only same-app relative paths are accepted as a post-login destination (no open redirect). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  if (next.startsWith('/login')) return '/';
  return next;
}
