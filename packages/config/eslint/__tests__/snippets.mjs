const lines = (count, toLine) => Array.from({ length: count }, (_, i) => toLine(i)).join('\n');

export const manyLines = (count) => `${lines(count, (i) => `export const v${i} = ${i};`)}\n`;

export const branchyFunction = (branches) =>
  `export function pick(a: number): number {\n${lines(
    branches,
    (i) => `  if (a === ${i}) {\n    return ${i};\n  }`,
  )}\n  return -1;\n}\n`;

export const longFunction = (bodyLines) =>
  `export function sum(): number {\n  let total = 0;\n${lines(
    bodyLines,
    (i) => `  total += ${i};`,
  )}\n  return total;\n}\n`;

export const manyStatements = (count) =>
  `export function sum(): number {\n  let total = 0; ${lines(
    count,
    (i) => `total += ${i};`,
  ).replace(/\n/g, ' ')}\n  return total;\n}\n`;

export const manyParams = (count) =>
  `export function f(${lines(count, (i) => `p${i}: number`).replace(/\n/g, ', ')}): number {\n  return p0;\n}\n`;

export const nestedIfs = (depth) => {
  const open = lines(depth, (i) => `${'  '.repeat(i + 1)}if (a > ${i}) {`);
  const close = lines(depth, (i) => `${'  '.repeat(depth - i)}}`);
  return `export function deep(a: number): number {\n${open}\n${'  '.repeat(depth + 1)}return a;\n${close}\n  return 0;\n}\n`;
};

export const repeatedString = (times) =>
  `export const labels = [${lines(times, () => `'duplicated-literal'`).replace(/\n/g, ', ')}];\n`;

const SUM_BODY = '  const b = a + 1;\n  const c = b * 2;\n  return c - 3;\n';

export const identicalFunctions = [
  `export function first(a: number): number {\n${SUM_BODY}}`,
  `export function second(a: number): number {\n${SUM_BODY}}`,
].join('\n');
