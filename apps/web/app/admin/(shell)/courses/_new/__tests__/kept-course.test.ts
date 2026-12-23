import { COURSE_KINDS } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_FORM } from '../../_form/course-form';
import { NEW_EDIT, withChange } from '../../_modules/edit';
import {
  forgetKeptCourse,
  KEPT_COURSE_KEY,
  keepCourse,
  ownerOf,
  readKeptCourse,
  type KeptCourse,
} from '../kept-course';

const CHANGED = withChange(NEW_EDIT, {
  do: 'add_item',
  home: { key: 'new-1', title: 'Untitled' },
  item: {
    key: 'new-2',
    id: null,
    title: 'Price talk',
    description: null,
    content: {
      kind: 'video',
      url: 'https://media.example.org/price-talk.mp4',
      file: null,
      durationSeconds: null,
      completionPercent: 80,
    },
    started: false,
  },
});

const TYPED: KeptCourse = {
  step: 'content',
  edit: CHANGED,
  values: {
    ...EMPTY_FORM,
    title: 'Price talk',
    description: 'How to talk about price.',
    category: 'Sales',
    url: 'https://media.example.org/price-talk.mp4',
    kind: 'video',
    minutes: '12',
    seconds: '34',
    percent: '80',
  },
};

const ADMIN = ownerOf({ id: 'a-person', organisationId: 'an-organisation' });
const KEPT = { owner: ADMIN, ...TYPED };

const MADE: readonly string[] = ['link', 'video'];
// Every other kind a course can have, and one that no version knows yet.
const NEVER_MADE = [...COURSE_KINDS, 'a-later-kind'].filter((kind) => !MADE.includes(kind));

interface MemoryStorage {
  readonly length: number;
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function memoryStorage(): MemoryStorage {
  const kept = new Map<string, string>();
  return {
    get length() {
      return kept.size;
    },
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => {
      kept.set(key, value);
    },
    removeItem: (key) => {
      kept.delete(key);
    },
  };
}

// Each test gets storage of its own. What `window` has by itself depends on the Node the tests
// run on: a newer one keeps its own `sessionStorage` in place of jsdom's, and has no
// `localStorage` at all.
let tab = memoryStorage();
let everyTab = memoryStorage();

const stored = (): string | null => tab.getItem(KEPT_COURSE_KEY);
const store = (raw: string): void => tab.setItem(KEPT_COURSE_KEY, raw);

beforeEach(() => {
  tab = memoryStorage();
  everyTab = memoryStorage();
  vi.stubGlobal('sessionStorage', tab);
  vi.stubGlobal('localStorage', everyTab);
});
afterEach(() => vi.unstubAllGlobals());

describe('the new course this tab keeps', () => {
  it('has nothing before anything was kept', () => {
    expect(readKeptCourse(ADMIN)).toBeNull();
  });

  it('gives back every field and the step as they were kept', () => {
    keepCourse(ADMIN, TYPED);
    expect(readKeptCourse(ADMIN)).toEqual(TYPED);
  });

  it('is kept for the tab only, under a key that names its version', () => {
    keepCourse(ADMIN, TYPED);
    expect(KEPT_COURSE_KEY).toMatch(/\.v\d+$/);
    expect(stored()).not.toBeNull();
    expect(tab.length).toBe(1);
    expect(everyTab.length).toBe(0);
  });

  it('keeps the course fields and the step, and nothing else', () => {
    keepCourse(ADMIN, { ...TYPED, extra: 'not part of a course' } as KeptCourse);
    expect(Object.keys(JSON.parse(stored() ?? '{}') as object).sort()).toEqual([
      'edit',
      'owner',
      'step',
      'values',
    ]);
    expect(Object.keys(readKeptCourse(ADMIN) ?? {}).sort()).toEqual(['edit', 'step', 'values']);
    expect(Object.keys(readKeptCourse(ADMIN)?.values ?? {}).sort()).toEqual(
      Object.keys(EMPTY_FORM).sort(),
    );
  });

  it('is gone once forgotten', () => {
    keepCourse(ADMIN, TYPED);
    forgetKeptCourse();
    expect(readKeptCourse(ADMIN)).toBeNull();
    expect(stored()).toBeNull();
  });
});

describe('a new course someone else left in this tab', () => {
  it.each([
    ['another person', ownerOf({ id: 'another-person', organisationId: 'an-organisation' })],
    ['another organisation', ownerOf({ id: 'a-person', organisationId: 'another-organisation' })],
  ])('is not shown to %s, and is cleared', (_who, other) => {
    keepCourse(ADMIN, TYPED);
    expect(readKeptCourse(other)).toBeNull();
    expect(stored()).toBeNull();
  });

  it('gives way to what the next person types', () => {
    const next = ownerOf({ id: 'another-person', organisationId: 'an-organisation' });
    keepCourse(ADMIN, TYPED);
    keepCourse(next, { ...TYPED, step: 'details' });
    expect(readKeptCourse(next)?.step).toBe('details');
    expect(readKeptCourse(ADMIN)).toBeNull();
  });
});

describe('something kept that is not a new course', () => {
  it.each([
    ['text that is not JSON', '{"step":'],
    ['another shape', JSON.stringify({ step: 'content' })],
    ['a step the wizard does not have', JSON.stringify({ ...KEPT, step: 'publish' })],
    [
      'a field of the wrong type',
      JSON.stringify({ ...KEPT, values: { ...TYPED.values, title: 7 } }),
    ],
    ['modules of another shape', JSON.stringify({ ...KEPT, edit: { draft: 'none' } })],
    ['a missing field', JSON.stringify({ ...KEPT, values: { title: 'Price talk' } })],
    ['no word of whose it is', JSON.stringify(TYPED)],
  ])('is ignored and cleared: %s', (_what, raw) => {
    store(raw);
    expect(readKeptCourse(ADMIN)).toBeNull();
    expect(stored()).toBeNull();
  });

  const withKind = (kind: string): string =>
    JSON.stringify({ ...KEPT, values: { ...TYPED.values, kind } });

  it.each(MADE)('is given back when its item is a %s, which this wizard makes', (kind) => {
    store(withKind(kind));
    expect(readKeptCourse(ADMIN)?.values.kind).toBe(kind);
  });

  it.each(NEVER_MADE)(
    'is ignored and cleared when its item is a %s, which this wizard never makes',
    (kind) => {
      store(withKind(kind));
      expect(readKeptCourse(ADMIN)).toBeNull();
      expect(stored()).toBeNull();
    },
  );
});

describe('a browser with its storage turned off', () => {
  const refuse = (): never => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  };

  const turnedOff = {
    'reaching it is refused': () =>
      Object.defineProperty(window, 'sessionStorage', { configurable: true, get: refuse }),
    'using it is refused': () =>
      vi.stubGlobal('sessionStorage', { getItem: refuse, setItem: refuse, removeItem: refuse }),
  };

  it.each(Object.entries(turnedOff))('keeps nothing and never throws when %s', (_how, off) => {
    keepCourse(ADMIN, TYPED);
    off();
    expect(() => window.sessionStorage.getItem(KEPT_COURSE_KEY)).toThrow();
    expect(() => keepCourse(ADMIN, { ...TYPED, step: 'preview' })).not.toThrow();
    expect(readKeptCourse(ADMIN)).toBeNull();
    expect(() => forgetKeptCourse()).not.toThrow();
    expect(stored()).toContain('"step":"content"');
  });
});
