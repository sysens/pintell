import { afterEach } from 'vitest';
import { builtinEnvironments } from 'vitest/runtime';

// The DOM is created here rather than through `environment: 'jsdom'`: a worker has a
// fixed 60 s to start, and importing jsdom on a loaded machine can take longer. Setup
// files run in the test phase, which has no such limit (same approach as packages/ui).
if (typeof document === 'undefined') {
  await builtinEnvironments.jsdom.setup(globalThis, {});
}

// Testing Library binds `screen` to `document.body` when first imported.
const { cleanup } = await import('@testing-library/react');

afterEach(() => {
  cleanup();
});
