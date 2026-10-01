import { afterEach } from 'vitest';
import { builtinEnvironments } from 'vitest/runtime';

// The DOM is created here rather than through `environment: 'jsdom'`. Vitest
// builds a configured environment while a worker starts, and a worker has a
// fixed 60 s to start; importing jsdom on a loaded machine was measured at
// 13 s warm and 148 s cold. Setup files run in the test phase, which has no
// such limit. This is the same environment object `environment: 'jsdom'` uses.
if (typeof document === 'undefined') {
  await builtinEnvironments.jsdom.setup(globalThis, {});
}

// Testing Library binds `screen` to `document.body` when first imported, so it
// is loaded only once the DOM exists.
const { cleanup } = await import('@testing-library/react');

// Vitest runs without injected globals, so Testing Library cannot register its
// own after-each cleanup; without this, renders leak into the next test.
afterEach(() => {
  cleanup();
});
