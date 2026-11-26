// Shared ESLint flat configs. Every workspace picks exactly one preset:
//   nodeConfig  — compiled Node libraries (packages/*)
//   nestConfig  — NestJS applications (apps/api, apps/worker)
//   reactConfig — React component libraries (packages/ui)
//   nextConfig  — Next.js applications (apps/web, apps/console)
import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const IGNORES = [
  '**/dist/**',
  '**/.next/**',
  '**/coverage/**',
  '**/node_modules/**',
  '**/*.d.ts',
  '**/migrations/**',
  '**/next-env.d.ts',
];

/** Rules that encode the project's non-negotiables (see docs/CONVENTIONS.md). */
const PROJECT_RULES = {
  '@typescript-eslint/no-explicit-any': 'error',
  'no-restricted-syntax': [
    'error',
    {
      selector: 'TSUnknownKeyword',
      message: '`unknown` is not allowed. Model the type, or validate input with a Zod schema.',
    },
  ],
  'max-lines': ['error', { max: 300, skipBlankLines: false, skipComments: false }],
  '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
  '@typescript-eslint/no-import-type-side-effects': 'error',
  '@typescript-eslint/switch-exhaustiveness-check': 'error',
  '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
  // Promise#catch receives the rejection as `any`; code narrows it with instanceof
  // (see ensureError in @pintell/contracts) instead of annotating it `unknown`.
  '@typescript-eslint/use-unknown-in-catch-callback-variable': 'off',
  // Nest takes its bootstrap options as plain literals typed by option classes
  // (NestApplicationContextOptions), and abstract classes double as DI tokens whose
  // test fakes are literals by design; neither is ever checked with instanceof.
  '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
  eqeqeq: ['error', 'always'],
  curly: ['error', 'all'],
  'no-console': 'error',
  'no-restricted-imports': [
    'error',
    { patterns: [{ group: ['**/dist/*', '**/src/*'], message: 'Import packages by name.' }] },
  ],
};

function typescriptBase(tsconfigRootDir) {
  return [
    { ignores: IGNORES },
    js.configs.recommended,
    ...tseslint.configs.strictTypeChecked,
    ...tseslint.configs.stylisticTypeChecked,
    {
      languageOptions: {
        parserOptions: { projectService: true, tsconfigRootDir },
      },
      rules: PROJECT_RULES,
    },
    {
      files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
      extends: [tseslint.configs.disableTypeChecked],
    },
  ];
}

export function nodeConfig(tsconfigRootDir) {
  return defineConfig(
    ...typescriptBase(tsconfigRootDir),
    { languageOptions: { globals: globals.node } },
    prettier,
  );
}

export function nestConfig(tsconfigRootDir) {
  return defineConfig(
    ...typescriptBase(tsconfigRootDir),
    {
      languageOptions: { globals: globals.node },
      rules: {
        // Nest resolves providers from emitted constructor metadata, which only
        // exists for value imports. Type-only imports would silently break DI.
        '@typescript-eslint/consistent-type-imports': 'off',
        '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      },
    },
    prettier,
  );
}

export function reactConfig(tsconfigRootDir) {
  return defineConfig(
    ...typescriptBase(tsconfigRootDir),
    reactHooks.configs.flat.recommended,
    { languageOptions: { globals: globals.browser } },
    prettier,
  );
}

export function nextConfig(tsconfigRootDir) {
  return defineConfig(
    ...typescriptBase(tsconfigRootDir),
    reactHooks.configs.flat.recommended,
    nextPlugin.configs['core-web-vitals'],
    { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
    prettier,
  );
}
