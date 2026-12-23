import { describe, expect, it } from 'vitest';
import { ruleIdsFor } from './lint-helper.mjs';

const RULE = 'no-restricted-imports';

const importOf = (source) => `import { x } from '${source}';\nexport { x };\n`;

const FORBIDDEN = [
  ['packages/ui/src/a.ts', '@open-lms/web'],
  ['packages/db/src/a.ts', '@open-lms/api'],
  ['packages/standards/src/a.ts', '@open-lms/api/src/app'],
  ['packages/connectors/src/a.ts', '../../../apps/web/app/page'],
  ['packages/contracts/src/a.ts', '@open-lms/db'],
  ['packages/contracts/src/a.ts', '@open-lms/standards'],
  ['packages/contracts/src/a.ts', '@open-lms/web'],
  ['packages/contracts/src/a.ts', '../../../apps/api/src/app'],
  ['packages/ui/src/a.tsx', '@open-lms/db'],
  ['apps/web/app/page.tsx', '@open-lms/api'],
  ['apps/web/app/admin/page.tsx', '@open-lms/api/src/app'],
  ['apps/web/app/page.tsx', '@open-lms/db'],
  ['apps/web/app/page.tsx', '../../../apps/api/src/app'],
  ['apps/api/src/a.ts', '@open-lms/web'],
  ['apps/api/src/a.ts', '../../../apps/web/app/page'],
];

const ALLOWED = [
  ['packages/contracts/src/a.ts', 'zod'],
  ['packages/contracts/src/a.ts', './health.js'],
  ['packages/connectors/src/a.ts', '@open-lms/contracts'],
  ['packages/ui/src/a.tsx', 'react'],
  ['packages/db/src/a.ts', 'drizzle-orm'],
  ['apps/api/src/a.ts', '@open-lms/db'],
  ['apps/api/src/a.ts', '@open-lms/contracts'],
  ['apps/web/app/page.tsx', '@open-lms/ui'],
  ['apps/web/app/page.tsx', '@open-lms/contracts'],
];

describe('import boundaries', () => {
  it.each(FORBIDDEN)('%s may not import %s', async (filePath, source) => {
    expect(await ruleIdsFor(importOf(source), filePath)).toContain(RULE);
  });

  it.each(ALLOWED)('%s may import %s', async (filePath, source) => {
    expect(await ruleIdsFor(importOf(source), filePath)).not.toContain(RULE);
  });
});
