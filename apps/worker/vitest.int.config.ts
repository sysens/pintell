import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Integration tests (`*.int.test.ts`) against a real PostgreSQL: `bun run test:int` at the
// root. Each suite creates, migrates and drops its own database on the TEST_DATABASE_URL
// server. The regular run skips these tests; asking for this run without a server is a
// mistake, not a pass.
if ((process.env.TEST_DATABASE_URL ?? '').trim() === '') {
  throw new Error('TEST_DATABASE_URL is not set (see .env.example, "Integration tests").');
}

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.int.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
    // Each suite migrates a fresh database first.
    hookTimeout: 120_000,
  },
});
