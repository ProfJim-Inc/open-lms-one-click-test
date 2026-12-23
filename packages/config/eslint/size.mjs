import { TEST_FILES } from './files.mjs';

const SKIP_NOISE = { skipBlankLines: true, skipComments: true };

export const SIZE_LIMITS = {
  complexity: 10,
  maxLines: 200,
  maxLinesPerFunction: 40,
  maxParams: 5,
  maxDepth: 4,
  maxStatements: 50,
};

export const sizeRules = {
  rules: {
    complexity: ['error', SIZE_LIMITS.complexity],
    'max-lines': ['error', { max: SIZE_LIMITS.maxLines, ...SKIP_NOISE }],
    'max-lines-per-function': ['error', { max: SIZE_LIMITS.maxLinesPerFunction, ...SKIP_NOISE }],
    'max-params': ['error', SIZE_LIMITS.maxParams],
    'max-depth': ['error', SIZE_LIMITS.maxDepth],
    'max-statements': ['error', SIZE_LIMITS.maxStatements],
  },
};

// Long parametrised tables are normal in tests; structure there is judged in review instead.
export const testSizeExemptions = {
  files: TEST_FILES,
  rules: {
    'max-lines': 'off',
    'max-lines-per-function': 'off',
    'max-statements': 'off',
  },
};
