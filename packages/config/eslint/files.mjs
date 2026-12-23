import { fileURLToPath, URL } from 'node:url';

export const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/');

export const TEST_FILES = ['**/*.test.ts', '**/*.test.tsx', '**/__tests__/**', 'e2e/**'];
