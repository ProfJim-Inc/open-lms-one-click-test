import { fileURLToPath, URL } from 'node:url';
import path from 'node:path';
import { ESLint } from 'eslint';

export const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

const createLinter = (options = {}) =>
  new ESLint({
    cwd: REPO_ROOT,
    overrideConfigFile: path.join(REPO_ROOT, 'eslint.config.mjs'),
    ...options,
  });

const checker = createLinter();
const fixer = createLinter({ fix: true });

const lintWith = async (linter, code, relativePath) => {
  const [result] = await linter.lintText(code, { filePath: path.join(REPO_ROOT, relativePath) });
  return result;
};

export const ruleIdsFor = async (code, relativePath) => {
  const result = await lintWith(checker, code, relativePath);
  return result.messages.map((message) => message.ruleId);
};

export const fixedOutputFor = async (code, relativePath) => {
  const result = await lintWith(fixer, code, relativePath);
  return result.output ?? code;
};
