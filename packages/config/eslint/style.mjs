const UNUSED_PREFIX = '^_';

export const styleRules = {
  rules: {
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/consistent-type-imports': [
      'error',
      { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
    ],
    '@typescript-eslint/no-unused-vars': [
      'error',
      {
        argsIgnorePattern: UNUSED_PREFIX,
        varsIgnorePattern: UNUSED_PREFIX,
        caughtErrorsIgnorePattern: UNUSED_PREFIX,
        destructuredArrayIgnorePattern: UNUSED_PREFIX,
      },
    ],
    curly: ['error', 'all'],
    'no-nested-ternary': 'error',
    'no-console': ['error', { allow: ['warn', 'error', 'info'] }],
    eqeqeq: ['error', 'always'],
    'no-unreachable': 'error',
  },
};
