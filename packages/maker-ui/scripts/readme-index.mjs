// CLI: `node scripts/readme-index.mjs` rewrites the README component index; `--check` fails when it is stale.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runReadmeIndex } from './readmeIndex.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const result = await runReadmeIndex({
  root,
  readmePath: join(root, 'README.md'),
  componentsDir: join(root, 'src', 'components'),
  check: process.argv.includes('--check'),
});
(result.ok ? console.log : console.error)(result.message);
process.exitCode = result.ok ? 0 : 1;
