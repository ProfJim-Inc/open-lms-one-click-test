import { describe, expect, it } from 'vitest';
import { canBePublished } from '../values.js';

const page = { kind: 'link', durationSeconds: null } as const;
const film = { kind: 'video', durationSeconds: 600 } as const;
const unmeasured = { kind: 'video', durationSeconds: null } as const;

describe('whether modules can be given to learners', () => {
  it.each([
    ['no modules', [], false],
    ['modules with nothing in them', [{ items: [] }, { items: [] }], false],
    ['one item', [{ items: [page] }], true],
    ['an item in a later module', [{ items: [] }, { items: [film] }], true],
    ['a video with its length', [{ items: [page, film] }], true],
    ['a video without its length', [{ items: [page, unmeasured] }], false],
    [
      'a video without its length in a later module',
      [{ items: [page] }, { items: [unmeasured] }],
      false,
    ],
    [
      'every other kind',
      [
        {
          items: [
            { kind: 'coach', durationSeconds: null },
            { kind: 'scorm', durationSeconds: null },
          ],
        },
      ],
      true,
    ],
  ] as const)('says so for %s', (_, modules, expected) => {
    expect(canBePublished(modules)).toBe(expected);
  });
});
