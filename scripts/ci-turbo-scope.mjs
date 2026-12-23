// Writes `turbo-args` to the GitHub step output: `--affected` or empty. See turbo-scope.mjs.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import process from 'node:process';
import { turboScope } from './turbo-scope.mjs';

const { TURBO_SCM_BASE: base, TURBO_SCM_HEAD: head = 'HEAD', GITHUB_OUTPUT } = process.env;

function changedFiles() {
  if (!base) {
    return null;
  }
  const diff = execFileSync('git', ['diff', '--name-only', `${base}...${head}`], {
    encoding: 'utf8',
  });
  return diff.split('\n').filter(Boolean);
}

const { args, reason } = turboScope(changedFiles());
process.stdout.write(`${reason}\n`);
if (GITHUB_OUTPUT) {
  appendFileSync(GITHUB_OUTPUT, `turbo-args=${args}\n`);
}
