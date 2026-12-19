import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  { files: ['scripts/**/*.mjs', 'tests/**/*.mjs'], rules: { 'no-undef': 'error' } },
  globalIgnores(['**/.next/**', '**/.local/**', '**/next-env.d.ts']),
  {
    files: ['src/shared/**/*.{ts,tsx}', 'src/config/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/server/**', 'node:*'],
              message: 'Shared and UI modules must not import server internals.',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: 'Read configuration only in src/server/config.ts.',
        },
      ],
    },
  },
]);
