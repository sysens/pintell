import { defineConfig } from 'vitest/config';

// Integration tests (`*.int.test.ts`) against a real PostgreSQL with pgvector:
// `bun run test:int` at the root. The global setup creates and migrates a throwaway
// database on the TEST_DATABASE_URL server and drops it afterwards. The regular run skips
// these tests; asking for this run without a server is a mistake, not a pass.
if ((process.env.TEST_DATABASE_URL ?? '').trim() === '') {
  throw new Error('TEST_DATABASE_URL is not set (see .env.example, "Integration tests").');
}

export default defineConfig({
  test: {
    include: ['src/**/*.int.test.ts'],
    environment: 'node',
    globalSetup: ['src/__fixtures__/it-global-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
