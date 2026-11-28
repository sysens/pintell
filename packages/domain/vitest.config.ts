import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // The expert seat and title rules are Unicode-aware patterns that the engine
    // compiles when first used, so the first case of each matching test file pays
    // for all of them: a fifth of a second on a laptop, 4 to 5 s on a busy two-core
    // runner. The 5 s default failed `expert-fit-score` on `main` twice in a row
    // (5.1 s) with `expert-seats` at 4.1 s beside it. Same limit as the API and worker.
    testTimeout: 20_000,
  },
});
