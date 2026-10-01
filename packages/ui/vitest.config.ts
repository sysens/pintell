import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // jsdom is installed by the setup file; see the note there.
    environment: 'node',
    setupFiles: ['./src/testing/setup.ts'],
    // One worker creates the DOM once and runs the files in turn: on a machine
    // shared with other builds, parallel workers each importing jsdom cost more
    // memory and time than the whole suite. Test files share no module state,
    // and Testing Library cleanup runs after every test.
    isolate: false,
    fileParallelism: false,
  },
});
