import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // jsdom is installed by the setup file (see packages/ui/src/testing/setup.ts
    // for why: a worker has 60 s to start, and importing jsdom can take longer).
    environment: 'node',
    setupFiles: ['./src/testing/setup.ts'],
    // One worker: the DOM is created once and files run in turn.
    isolate: false,
    fileParallelism: false,
  },
});
