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
    // jsdom is installed by the setup file (see the note there), as in packages/ui.
    environment: 'node',
    setupFiles: ['./src/testing/setup.ts'],
    // One worker creates the DOM once and runs the files in turn: on a loaded machine,
    // parallel workers each importing jsdom cost more than the whole suite.
    isolate: false,
    fileParallelism: false,
  },
});
