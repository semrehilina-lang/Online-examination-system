/**
 * Starts the development mock API (ADR-035) before the app renders. Both conditions are
 * compile-time constants, so production builds drop the import and never contain the mocks
 * (scripts/check-no-mocks.mjs verifies this).
 */
export const mockingEnabled =
  process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_API_MOCKING === 'enabled';

export async function enableMocking(): Promise<void> {
  if (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_API_MOCKING === 'enabled') {
    const { startMockApi } = await import('@oes/mocks/browser');
    await startMockApi('MANAGEMENT');
  }
}
