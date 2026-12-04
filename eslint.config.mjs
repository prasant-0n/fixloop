import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/node_modules/**',
      '**/coverage/**',
      'apps/web/next-env.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['apps/api/src/**/*.ts'],
    plugins: {
      boundaries,
    },
    settings: {
      'boundaries/elements': [
        {
          type: 'api-module',
          pattern: 'apps/api/src/modules/*',
          capture: ['module'],
        },
        {
          type: 'api-shared',
          pattern: 'apps/api/src/shared',
        },
      ],
      'boundaries/files': [
        {
          pattern: 'apps/api/src/modules/*/*.facade.ts',
          category: 'facade',
        },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          policies: [
            {
              from: { element: { type: 'api-module' } },
              disallow: {
                to: {
                  element: {
                    type: 'api-module',
                    captured: { module: '!{{from.element.captured.module}}' },
                  },
                  file: { categories: ['!facade'] },
                },
              },
              message:
                'Modular monolith violation: cross-module imports must use *.facade.ts or @fixloop/contracts.',
            },
          ],
        },
      ],
    },
  },
);
