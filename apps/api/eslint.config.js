import { nestConfig } from '@pintell/config-eslint';

export default [
  ...nestConfig(import.meta.dirname),
  {
    rules: {
      // `method(this: void)` is how a method declares it never uses `this`, which is
      // what lets tests pass controller handlers around as metadata keys.
      '@typescript-eslint/no-invalid-void-type': ['error', { allowAsThisParameter: true }],
    },
  },
];
