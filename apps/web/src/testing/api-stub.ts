/**
 * A stand-in for `@/lib/api/browser`, shared by the test files whose
 * components read the API through common modules (`@/lib/profile/queries`,
 * the panel state). The suite runs with `isolate: false`, so a module loaded
 * by one file keeps the mock it was loaded with; every file mocking through
 * this one module sees the same client, which each test sets in `apiStub`.
 *
 * Usage: `vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'))`.
 */
export const apiStub: { client: object } = { client: {} };

export function useApiClient(): object {
  return apiStub.client;
}

export function useApiErrorMessage(): (error: Error) => string {
  return (error) => error.message;
}
