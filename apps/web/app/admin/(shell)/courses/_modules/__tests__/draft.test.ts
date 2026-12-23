import { SaveModulesBody } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import type { CourseModules } from '../../../../../_api/course-shape';
import { applyChange } from '../changes';
import {
  draftOf,
  FIRST_DRAFT,
  isWhatWasSent,
  nextKey,
  sameDraft,
  savedOf,
  UNTITLED,
} from '../draft';

const ids = (last: number): string => `22222222-2222-4222-8222-${String(last).padStart(12, '0')}`;
const [BASICS, WELCOME, GAME] = [ids(1), ids(2), ids(3)];
const LINK = {
  kind: 'link',
  url: 'https://learn.example.org/welcome',
  completionRule: 'on_confirm',
} as const;

const STORED: Pick<CourseModules, 'modules'> = {
  modules: [
    {
      id: BASICS,
      title: 'The basics',
      items: [
        { id: WELCOME, title: 'Welcome', description: null, content: LINK, started: true },
        {
          id: GAME,
          title: 'Pricing game',
          description: null,
          content: { kind: 'scorm' },
          started: false,
        },
      ],
    },
  ],
};

describe('a draft of what a course is made of', () => {
  it('sends nothing about what an item opens when that did not change', () => {
    const was = draftOf(STORED);
    expect(savedOf(was, was)).toEqual([
      {
        id: BASICS,
        title: 'The basics',
        items: [
          { id: WELCOME, title: 'Welcome', description: null },
          { id: GAME, title: 'Pricing game', description: null },
        ],
      },
    ]);
  });

  it('sends what an item opens once it changed, and never a package', () => {
    const was = draftOf(STORED);
    const [welcome, game] = was[0]?.items ?? [];
    const content = { ...LINK, url: 'https://learn.example.org/hello' };
    const home = { key: BASICS, title: 'The basics' };
    const draft = [
      { do: 'change_item', home, item: { ...welcome!, content } } as const,
      { do: 'change_item', home, item: { ...game!, title: 'Game' } } as const,
    ].reduce(applyChange, was);
    expect(savedOf(draft, was)[0]?.items).toEqual([
      { id: WELCOME, title: 'Welcome', description: null, content },
      { id: GAME, title: 'Game', description: null },
    ]);
  });

  it('sends new modules and items without an id, in a shape the API takes', () => {
    const item = {
      key: 'new-2',
      id: null,
      title: 'Welcome',
      description: 'What this covers',
      content: LINK,
      started: false,
    };
    const home = { key: 'new-1', title: UNTITLED };
    const modules = savedOf(applyChange(FIRST_DRAFT, { do: 'add_item', home, item }), FIRST_DRAFT);
    expect(modules).toEqual([
      {
        title: UNTITLED,
        items: [{ title: 'Welcome', description: 'What this covers', content: LINK }],
      },
    ]);
    expect(SaveModulesBody.safeParse({ revision: 0, modules }).success).toBe(true);
  });

  it('sends a video in a shape the API takes, and an uploaded one never', () => {
    const video = { kind: 'video', durationSeconds: 60, completionPercent: 80 } as const;
    const address = 'https://media.example.org/a.mp4';
    const file = {
      videoId: ids(9),
      fileName: 'a.mp4',
      byteSize: 10,
      contentType: 'video/mp4',
      durationSeconds: 60,
      uploadedAt: '2026-11-02T09:00:00.000Z',
    } as const;
    const base = { id: null, description: null, started: false };
    const items = [
      { ...base, key: 'new-2', title: 'Clip', content: { ...video, url: address, file: null } },
      { ...base, key: 'new-3', title: 'Upload', content: { ...video, url: null, file } },
    ];
    const [module] = savedOf([{ ...FIRST_DRAFT[0]!, items }], FIRST_DRAFT);
    expect(module?.items).toEqual([
      { title: 'Clip', description: null, content: { ...video, url: address } },
      { title: 'Upload', description: null },
    ]);
    const modules = [{ ...module!, items: module!.items.slice(0, 1) }];
    expect(SaveModulesBody.safeParse({ revision: 0, modules }).success).toBe(true);
  });

  it('gives an empty course an empty module, and the one part of an old course a name', () => {
    expect(draftOf({ modules: [] })).toEqual(FIRST_DRAFT);
    const old = { modules: [{ ...STORED.modules[0]!, title: null }] };
    expect(draftOf(old)[0]?.title).toBe(UNTITLED);
  });

  it('knows an unchanged list from a changed one', () => {
    const was = draftOf(STORED);
    expect(sameDraft(was, draftOf(STORED))).toBe(true);
    const renamed = applyChange(was, { do: 'rename_module', key: BASICS, title: 'Basics' });
    expect(sameDraft(renamed, was)).toBe(false);
    const game = was[0]!.items[1]!;
    expect(sameDraft(applyChange(was, { do: 'remove_item', item: game }), was)).toBe(false);
  });

  it('knows its own work again when the answer to a save was lost', () => {
    const stored = draftOf(STORED);
    const sent = stored.map((module) => ({
      ...module,
      key: 'new-1',
      id: null,
      title: ` ${module.title} `,
      items: module.items.map((item, index) => ({ ...item, key: `new-${index + 2}`, id: null })),
    }));
    expect(isWhatWasSent(stored, sent)).toBe(true);
    expect(isWhatWasSent(stored, [...sent, ...FIRST_DRAFT])).toBe(false);
    expect(isWhatWasSent(stored, [{ ...sent[0]!, items: [] }])).toBe(false);
  });

  it('never gives out a key twice', () => {
    const more = applyChange(FIRST_DRAFT, {
      do: 'add_module',
      module: { key: nextKey(FIRST_DRAFT), id: null, title: UNTITLED, items: [] },
    });
    const keys = [...more.map(({ key }) => key), nextKey(more), nextKey(FIRST_DRAFT)];
    expect(new Set(keys.slice(0, 3)).size).toBe(3);
    // Not used again once it is removed: a save without an answer may still know it.
    expect(keys[3]).not.toBe('new-2');
  });
});
