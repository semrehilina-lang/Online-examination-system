export * from './authz/permissions';
export * from './authz/roles';
export * from './common';
export * from './endpoint';
export * from './errors';
export * from './schemas/identity';

import { identityEndpoints } from './endpoints/identity';

/** Every endpoint the frontends use, grouped by area. */
export const endpoints = {
  identity: identityEndpoints,
} as const;

export { identityEndpoints };
