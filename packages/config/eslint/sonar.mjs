import sonarjs from 'eslint-plugin-sonarjs';
import { TEST_FILES } from './files.mjs';

export const sonarRules = {
  plugins: { sonarjs },
  rules: {
    'sonarjs/cognitive-complexity': ['error', 15],
    'sonarjs/no-identical-functions': 'error',
    'sonarjs/no-duplicate-string': ['error', { threshold: 3 }],
    'sonarjs/no-dead-store': 'error',
  },
};

// Tests repeat fixtures and near-identical cases on purpose, so they stay readable on their own.
export const testSonarExemptions = {
  files: TEST_FILES,
  rules: {
    'sonarjs/no-duplicate-string': 'off',
    'sonarjs/no-identical-functions': 'off',
  },
};
