import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import { standards } from './packages/config/eslint/index.mjs';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/.next/**', '**/node_modules/**', '**/next-env.d.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...standards,
);
