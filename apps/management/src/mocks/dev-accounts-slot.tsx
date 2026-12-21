'use client';

import dynamic from 'next/dynamic';

/**
 * The development accounts panel, or null. The condition is a compile-time constant, so in
 * production builds the import below is removed with the dead branch.
 */
export const DevAccountsSlot =
  process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_API_MOCKING === 'enabled'
    ? dynamic(() => import('./dev-accounts-panel'), { ssr: false })
    : null;
