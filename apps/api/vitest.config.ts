import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Nest resolves providers from `design:paramtypes`, which esbuild (Vitest's default
// transformer) does not emit. SWC reads the decorator settings from tsconfig.json.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Several suites boot a real Nest + Fastify application; the first test in
    // a file pays the cold SWC transform of that module graph, measured at up
    // to ~10 s on a busy two-core runner. The 5 s default made them flaky.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
