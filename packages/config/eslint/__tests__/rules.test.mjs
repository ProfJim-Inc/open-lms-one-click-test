import { describe, expect, it } from 'vitest';
import { fixedOutputFor, ruleIdsFor } from './lint-helper.mjs';
import {
  branchyFunction,
  identicalFunctions,
  longFunction,
  manyLines,
  manyParams,
  manyStatements,
  nestedIfs,
  repeatedString,
} from './snippets.mjs';

const SOURCE = 'packages/standards/src/a.ts';
const TEST_FILES = ['packages/db/src/a.test.ts', 'apps/web/app/__tests__/a.tsx', 'e2e/specs/a.ts'];

const VIOLATIONS = [
  ['complexity', branchyFunction(10)],
  ['max-lines', manyLines(201)],
  ['max-lines-per-function', longFunction(37)],
  ['max-params', manyParams(6)],
  ['max-depth', nestedIfs(5)],
  ['max-statements', manyStatements(49)],
  ['sonarjs/cognitive-complexity', nestedIfs(6)],
  ['sonarjs/no-duplicate-string', repeatedString(3)],
  ['sonarjs/no-identical-functions', identicalFunctions],
  [
    'sonarjs/no-dead-store',
    'export function f(): number {\n  let x = Math.random();\n  x = 2;\n  return x;\n}\n',
  ],
  ['no-unreachable', "export function f(): number {\n  return 1;\n  console.warn('x');\n}\n"],
  ['@typescript-eslint/no-explicit-any', 'export const x: any = 1;\n'],
  [
    '@typescript-eslint/consistent-type-imports',
    "import { Foo } from './foo.js';\nexport const f = (x: Foo): Foo => x;\n",
  ],
  ['@typescript-eslint/no-unused-vars', 'const unused = 1;\n'],
  ['curly', 'export function f(a: boolean): number {\n  if (a) return 1;\n  return 0;\n}\n'],
  ['no-nested-ternary', 'export const f = (a: number): number => (a ? (a > 1 ? 2 : 1) : 0);\n'],
  ['no-console', "console.log('hi');\n"],
  ['eqeqeq', 'export const f = (a: unknown, b: unknown): boolean => a == b;\n'],
];

const WITHIN_LIMITS = [
  ['complexity', branchyFunction(9)],
  ['max-lines', manyLines(200)],
  ['max-lines-per-function', longFunction(36)],
  ['max-params', manyParams(5)],
  ['max-depth', nestedIfs(4)],
  ['max-statements', manyStatements(48)],
  ['sonarjs/no-duplicate-string', repeatedString(2)],
  ['@typescript-eslint/no-unused-vars', 'export const f = (_a: number): number => 1;\n'],
  ['no-console', "console.warn('a');\nconsole.error('b');\nconsole.info('c');\n"],
];

const EXEMPT_IN_TESTS = [
  ['max-lines', manyLines(201)],
  ['max-lines-per-function', longFunction(37)],
  ['max-statements', manyStatements(49)],
  ['sonarjs/no-duplicate-string', repeatedString(3)],
  ['sonarjs/no-identical-functions', identicalFunctions],
];

const STILL_APPLIED_IN_TESTS = [
  ['complexity', branchyFunction(10)],
  ['no-console', "console.log('hi');\n"],
  ['@typescript-eslint/no-explicit-any', 'export const x: any = 1;\n'],
];

const crossWithTestFiles = (rows) =>
  TEST_FILES.flatMap((filePath) => rows.map(([rule, code]) => [rule, filePath, code]));

describe('source files', () => {
  it.each(VIOLATIONS)('%s is reported', async (rule, code) => {
    expect(await ruleIdsFor(code, SOURCE)).toContain(rule);
  });

  it.each(WITHIN_LIMITS)('%s allows code within its limit', async (rule, code) => {
    expect(await ruleIdsFor(code, SOURCE)).not.toContain(rule);
  });

  it('fixes type-only imports to the inline style', async () => {
    const code =
      "import { Foo, bar } from './foo.js';\nexport const f = (x: Foo): Foo => bar(x);\n";
    expect(await fixedOutputFor(code, SOURCE)).toContain(
      "import { type Foo, bar } from './foo.js';",
    );
  });
});

describe('test files', () => {
  it.each(crossWithTestFiles(EXEMPT_IN_TESTS))('%s is off in %s', async (rule, filePath, code) => {
    expect(await ruleIdsFor(code, filePath)).not.toContain(rule);
  });

  it.each(crossWithTestFiles(STILL_APPLIED_IN_TESTS))(
    '%s still applies in %s',
    async (rule, filePath, code) => {
      expect(await ruleIdsFor(code, filePath)).toContain(rule);
    },
  );
});
