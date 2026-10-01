import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// esbuild (Vitest's default transform) drops decorator metadata, and Nest
// resolves constructor injection from exactly that metadata; SWC emits it.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Module tests compile a Nest application context; the first one in a file
    // pays the cold SWC transform, which the 5 s default cannot absorb on a busy
    // two-core CI runner.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
