import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const LEARNER_DIR = join(import.meta.dirname, '..', '..');
const SERVED = /^(page|route|default)\.(tsx?|jsx?|mdx?)$/;
const LOADING = /^loading\.tsx$/;
const GUARDED_PAGE = /^export default learner(Page[<(]|NotFoundPage\(\))/m;
const GUARDED_TITLE = /^export const generateMetadata = learnerTitle[<(]/m;
const OTHER_EXPORT = /^export (?!default learner|const generateMetadata = learnerTitle)/m;

function filesIn(folder: string, wanted: RegExp): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return filesIn(path, wanted);
    }
    return wanted.test(entry.name) ? [path] : [];
  });
}

const nameOf = (file: string): string => relative(LEARNER_DIR, file).replaceAll('\\', '/');
const FILES = filesIn(LEARNER_DIR, SERVED).map((file) => [
  nameOf(file),
  readFileSync(file, 'utf8'),
]);

// One further up would show first, in the shape of another page.
it('gives every page a loading screen of its own, right beside it', () => {
  expect(filesIn(LEARNER_DIR, LOADING).map(nameOf).sort()).toEqual(
    FILES.map(([name = '']) => name.replace('page.tsx', 'loading.tsx')).sort(),
  );
});

describe('everything served in the learner area goes through the guard', () => {
  it('finds every learner page and the page for unknown addresses', () => {
    expect(FILES.map(([name]) => name).sort()).toEqual([
      '(home)/page.tsx',
      '[...missing]/page.tsx',
      'analytics/page.tsx',
      'coach/page.tsx',
      'connections/return/page.tsx',
      'courses/(list)/page.tsx',
      'courses/[courseId]/(course)/page.tsx',
      'courses/[courseId]/items/[itemId]/page.tsx',
      'courses/[courseId]/upskill/page.tsx',
      'play/page.tsx',
      'settings/page.tsx',
      'skills/[skillId]/page.tsx',
    ]);
  });

  it.each(FILES)('%s is drawn only for a signed-in person', (_name, source) => {
    expect(source).toMatch(GUARDED_PAGE);
  });

  it.each(FILES)('%s names its browser tab only for a signed-in person', (_name, source) => {
    expect(source).toMatch(GUARDED_TITLE);
  });

  it.each(FILES)('%s exports nothing else Next.js would serve', (_name, source) => {
    expect(source).not.toMatch(OTHER_EXPORT);
  });
});
