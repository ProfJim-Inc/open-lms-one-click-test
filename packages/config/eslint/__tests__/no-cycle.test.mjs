import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPO_ROOT, ruleIdsFor } from './lint-helper.mjs';

const RULE = 'import/no-cycle';

// import/no-cycle follows imports on disk, so the modules have to exist as real files.
const FILES = {
  'a.ts': "import { b } from './b.js';\nexport const a = (): number => b() + 1;\n",
  'b.ts': "import { a } from './a.js';\nexport const b = (): number => a() + 1;\n",
  'leaf.ts': 'export const leaf = (): number => 1;\n',
  'root.ts': "import { leaf } from './leaf.js';\nexport const root = (): number => leaf() + 1;\n",
};

let fixtureDir;

const relativeToRoot = (name) => path.relative(REPO_ROOT, path.join(fixtureDir, name));

beforeAll(() => {
  fixtureDir = mkdtempSync(path.join(REPO_ROOT, 'packages/config/no-cycle-fixture-'));
  for (const [name, code] of Object.entries(FILES)) {
    writeFileSync(path.join(fixtureDir, name), code);
  }
});

afterAll(() => rmSync(fixtureDir, { recursive: true, force: true }));

describe('import cycles', () => {
  it('reports two modules that import each other', async () => {
    expect(await ruleIdsFor(FILES['a.ts'], relativeToRoot('a.ts'))).toContain(RULE);
  });

  it('allows a one-way import', async () => {
    expect(await ruleIdsFor(FILES['root.ts'], relativeToRoot('root.ts'))).not.toContain(RULE);
  });
});
