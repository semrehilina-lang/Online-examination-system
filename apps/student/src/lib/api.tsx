'use client';

import { type ApiClient, createApiClient } from '@oes/contracts/client';
import * as React from 'react';

const ApiContext = React.createContext<ApiClient | null>(null);

export function ApiProvider({
  client,
  children,
}: {
  client?: ApiClient;
  children: React.ReactNode;
}) {
  // Same-origin: the browser calls /api/v1 on this app's host (ADR-033).
  const [value] = React.useState(() => client ?? createApiClient());
  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>;
}

export function useApi(): ApiClient {
  const client = React.useContext(ApiContext);
  if (!client) throw new Error('useApi must be used inside <ApiProvider>');
  return client;
}
