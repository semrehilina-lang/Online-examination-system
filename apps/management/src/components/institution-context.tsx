'use client';

import type { InstitutionContext } from '@oes/contracts';
import * as React from 'react';

const Context = React.createContext<InstitutionContext | null>(null);

export const InstitutionContextProvider = Context.Provider;

/** The institution and membership of the current /i/[slug] route. */
export function useCurrentInstitution(): InstitutionContext {
  const value = React.useContext(Context);
  if (!value) throw new Error('useCurrentInstitution must be used below /i/[slug]');
  return value;
}
