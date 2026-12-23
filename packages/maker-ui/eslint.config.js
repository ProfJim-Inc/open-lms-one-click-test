import rootConfig from '../../eslint.config.mjs';

// The rules the source repo's shared config added on top of the recommended sets the root uses.
const SHARED_RULES = {
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  '@typescript-eslint/consistent-type-imports': 'error',
  'no-console': ['error', { allow: ['warn', 'error'] }],
  curly: ['error', 'all'],
};

const TESTS = ['src/**/__tests__/**'];
const COLOUR_LITERAL = String.raw`/#[0-9a-fA-F]{3,8}\b|rgba?\(/`;

export default [
  ...rootConfig,
  { ignores: ['**/coverage/**', 'e2e/test-results/**', 'e2e/playwright-report/**'] },
  { rules: SHARED_RULES },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      complexity: ['error', 10],
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
      'max-params': ['error', 5],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@open-lms/contracts', '@open-lms/contracts/*'],
              message: 'maker-ui stays free of business contracts.',
            },
            {
              group: [
                '**/apps/**',
                '@open-lms/api',
                '@open-lms/api/*',
                '@open-lms/web',
                '@open-lms/web/*',
              ],
              message: 'maker-ui must not import apps.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/theme/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=${COLOUR_LITERAL}]`,
          message: 'Colour literals live in src/theme only; read theme.maker tokens instead.',
        },
        {
          selector: `TemplateElement[value.raw=${COLOUR_LITERAL}]`,
          message: 'Colour literals live in src/theme only; read theme.maker tokens instead.',
        },
      ],
    },
  },
  {
    // Playwright specs drive the playground; same size limits as source.
    files: ['e2e/**/*.ts'],
    rules: {
      complexity: ['error', 10],
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
      'max-params': ['error', 5],
    },
  },
  {
    files: TESTS,
    rules: { 'max-lines': 'off', 'max-lines-per-function': 'off' },
  },
  {
    // Hex parsing and WCAG contrast tables need literal colours as their inputs.
    files: ['src/components/pickers/ColorPicker/__tests__/**'],
    rules: { 'no-restricted-syntax': 'off' },
  },
];
