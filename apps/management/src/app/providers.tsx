'use client';

import { isApiError } from '@oes/contracts/client';
import { ThemeProvider, Toaster } from '@oes/ui';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';
import { ApiProvider } from '@/lib/api';
import { queryKeys, retryUnlessClientError } from '@/lib/queries';
import { enableMocking, mockingEnabled } from '@/mocks/enable-mocking';

function makeQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      // A session that ended while the user worked: re-check it, and the gate sends them to sign in.
      onError: (error, query) => {
        if (
          isApiError(error) &&
          error.code === 'UNAUTHENTICATED' &&
          query.queryKey[0] !== 'session'
        ) {
          void client.invalidateQueries({ queryKey: queryKeys.session });
        }
      },
    }),
    defaultOptions: {
      queries: { retry: retryUnlessClientError, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
  return client;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(makeQueryClient);
  // Requests wait for the mock API when it is enabled; otherwise render at once.
  const [ready, setReady] = React.useState(!mockingEnabled);
  React.useEffect(() => {
    if (!mockingEnabled) return;
    void enableMocking().then(() => setReady(true));
  }, []);

  return (
    <ThemeProvider>
      <ApiProvider>
        <QueryClientProvider client={queryClient}>
          {ready ? children : null}
          <Toaster />
        </QueryClientProvider>
      </ApiProvider>
    </ThemeProvider>
  );
}
