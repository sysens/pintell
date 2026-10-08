import { afterEach, vi } from 'vitest';
import { builtinEnvironments } from 'vitest/runtime';

// The DOM is created here rather than through `environment: 'jsdom'`: a vitest
// worker has a fixed 60 s to start, and importing jsdom on a loaded machine
// can take longer. Setup files run in the test phase, which has no such limit.
if (typeof document === 'undefined') {
  await builtinEnvironments.jsdom.setup(globalThis, {});
}

// Public configuration the modules under test read at import time. Assigned, not
// defaulted: CI's job-level build placeholders (and a developer's shell) must not
// change what the tests assert.
process.env.NEXT_PUBLIC_APP_ENV = 'ci';
process.env.NEXT_PUBLIC_API_URL = 'http://localhost:4000';
process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = 'pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk';
process.env.NEXT_PUBLIC_SITE_URL = 'https://pintell.test';

// Radix popups (Select, Popover) measure their trigger, scroll the chosen item
// into view and track the pointer; jsdom has no layout and none of these.
if (typeof ResizeObserver === 'undefined') {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
}
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = vi.fn();
Element.prototype.releasePointerCapture = vi.fn();

const { cleanup } = await import('@testing-library/react');

afterEach(() => {
  cleanup();
});
