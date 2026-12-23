import { describe, expect, it } from 'vitest';
import * as sample from '../__fixtures__/modules.js';
import { LAUNCHED, OUTLINE } from '../__fixtures__/my-outline.js';
import {
  CourseModules,
  MAX_COURSE_ITEMS,
  MAX_COURSE_MODULES,
  MAX_ITEM_DESCRIPTION_LENGTH,
  MAX_MODULE_ITEMS,
  SaveModulesBody,
  UploadedCmi5Item,
  UploadedScormItem,
} from '../modules.js';
import { ItemLaunchResponse, MyOutline } from '../my-outline.js';

const content = { kind: 'link', url: 'https://example.test/a' };
const item = { title: 'Read this', content };
const items = (count: number) => Array.from({ length: count }, () => item);
const save = (...modules: unknown[]) => SaveModulesBody.safeParse({ revision: 0, modules });

describe('the example answers', () => {
  it.each([
    ['the modules of a course', CourseModules, sample.MODULES],
    ['a course that was never divided', CourseModules, sample.UNDIVIDED],
    ['a save', SaveModulesBody, sample.SAVE],
    ['a SCORM upload', UploadedScormItem, sample.UPLOADED_SCORM],
    ['a cmi5 upload', UploadedCmi5Item, sample.UPLOADED_CMI5],
    ['an outline', MyOutline, OUTLINE],
    ['an opened item', ItemLaunchResponse, LAUNCHED],
  ])('fit their shapes: %s', (_, shape, example) => {
    expect(shape.parse(example)).toEqual(example);
  });
});

describe('saving modules', () => {
  it('fills in what a new item leaves out', () => {
    expect(save({ title: ' Basics ', items: [item] }).data).toEqual({
      revision: 0,
      modules: [
        {
          title: 'Basics',
          items: [
            {
              title: 'Read this',
              content: { ...content, completionRule: 'on_confirm' },
            },
          ],
        },
      ],
    });
  });

  it('asks for the address of a video: an item cannot play an uploaded file yet', () => {
    const film = { title: 'Film', content: { kind: 'video', completionPercent: 50 } };
    const [issue] = save({ title: 'M', items: [film] }).error?.issues ?? [];
    expect(issue).toMatchObject({
      path: ['modules', 0, 'items', 0, 'content', 'url'],
      message: 'Give an address',
    });
  });

  it('takes a new item from the library, under its own name or another', () => {
    const libraryItemId = sample.PRICING;
    expect(save({ title: 'M', items: [{ libraryItemId }] }).success).toBe(true);
    const named = { libraryItemId, title: 'Mine', description: null };
    expect(save({ title: 'M', items: [named, named] }).success).toBe(true);
  });

  it('may empty the course', () => {
    expect(save().success).toBe(true);
    expect(save({ title: 'Later', items: [] }).success).toBe(true);
  });

  it('keeps the content of an item the course has when it is left out', () => {
    expect(save({ title: 'M', items: [{ id: sample.PRICING, title: 'Game' }] }).success).toBe(true);
  });

  it.each([
    ['a new item without content', { title: 'M', items: [{ title: 'Read this' }] }],
    [
      'a package sent as content',
      { title: 'M', items: [{ title: 'T', content: { kind: 'scorm' } }] },
    ],
    [
      'an LTI tool as an item',
      { title: 'M', items: [{ title: 'T', content: { kind: 'lti', toolId: sample.PRICING } }] },
    ],
    [
      'content next to an item of the library',
      { title: 'M', items: [{ ...item, libraryItemId: sample.PRICING }] },
    ],
    [
      'an item the course has as one from the library',
      { title: 'M', items: [{ id: sample.PRICING, libraryItemId: sample.PRICING }] },
    ],
    ['an item without any name', { title: 'M', items: [{ content }] }],
    ['a kept item without any name', { title: 'M', items: [{ id: sample.PRICING }] }],
    ['a module without a name', { title: ' ', items: [] }],
    ['an item without a name', { title: 'M', items: [{ ...item, title: '' }] }],
    ['a field it does not know', { title: 'M', items: [{ ...item, started: true }] }],
    [
      'a description over the limit',
      {
        title: 'M',
        items: [{ ...item, description: 'a'.repeat(MAX_ITEM_DESCRIPTION_LENGTH + 1) }],
      },
    ],
  ])('refuses %s', (_, module) => {
    expect(save(module).success).toBe(false);
  });

  it('refuses a save that does not say what it started from', () => {
    expect(SaveModulesBody.safeParse({ modules: [] }).success).toBe(false);
  });

  it('refuses the same module or item twice, in any letter case', () => {
    const id = 'aaaaaaaa-0000-4000-8000-000000000001';
    const twice = [
      { id, title: 'A' },
      { id: id.toUpperCase(), title: 'B' },
    ];
    expect(save(...twice.map((module) => ({ ...module, items: [] }))).success).toBe(false);
    expect(save(...twice.map((held) => ({ title: 'M', items: [held] }))).success).toBe(false);
  });

  it('holds the limits', () => {
    const full = Array.from({ length: MAX_COURSE_MODULES }, () => ({ title: 'M', items: [] }));
    expect(save(...full).success).toBe(true);
    expect(save(...full, { title: 'M', items: [] }).success).toBe(false);
    expect(save({ title: 'M', items: items(MAX_MODULE_ITEMS + 1) }).success).toBe(false);
    const most = Array.from({ length: MAX_COURSE_ITEMS / MAX_MODULE_ITEMS }, () => ({
      title: 'M',
      items: items(MAX_MODULE_ITEMS),
    }));
    expect(save(...most).success).toBe(true);
    expect(save(...most, { title: 'M', items: [item] }).success).toBe(false);
  });
});
