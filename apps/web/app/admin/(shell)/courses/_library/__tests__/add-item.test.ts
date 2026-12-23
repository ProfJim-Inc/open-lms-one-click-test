// @vitest-environment node
import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aLibraryItem } from '../../../../../../test/library';
import { addLibraryItem } from '../../../../../_api/library';
import { addItem } from '../add-item';
import { ITEM_ERRORS, SERVER_URL_ERROR } from '../copy';
import { EMPTY_ITEM } from '../item-form';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../_api/library', () => ({ addLibraryItem: vi.fn() }));

const PAGE = { ...EMPTY_ITEM, title: ' Price talk ', url: 'https://learn.example.org/p' };
const VIDEO = { ...PAGE, kind: 'video' as const };
const COACH = {
  ...PAGE,
  kind: 'coach' as const,
  url: 'https://coach.example.org',
  targetId: 'sales-1',
};
const sent = () => vi.mocked(addLibraryItem).mock.calls[0]?.[0];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(addLibraryItem).mockResolvedValue({ ok: true, data: aLibraryItem() });
});

describe('adding to the library', () => {
  it('sends a web page as the form says and draws the library again', async () => {
    expect(await addItem(PAGE)).toEqual({ kind: 'added', title: 'Our pricing page' });
    expect(sent()).toEqual({
      title: 'Price talk',
      description: null,
      thumbnailUrl: null,
      content: { kind: 'link', url: 'https://learn.example.org/p', completionRule: 'on_confirm' },
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/courses/library');
  });

  it('sends a video with its length, or without one', async () => {
    await addItem({ ...VIDEO, minutes: '2', seconds: '5' });
    expect(sent()?.content).toMatchObject({ kind: 'video', durationSeconds: 125 });
    vi.mocked(addLibraryItem).mockClear();
    await addItem(VIDEO);
    expect(sent()?.content).toMatchObject({ durationSeconds: null, completionPercent: 90 });
  });

  it('sends a coach with its server and its ID there', async () => {
    await addItem(COACH);
    expect(sent()?.content).toEqual({
      kind: 'coach',
      url: 'https://coach.example.org/',
      targetId: 'sales-1',
    });
  });

  it('leaves out what was typed for another type', async () => {
    await addItem({ ...PAGE, targetId: 'sales-1', minutes: 'x' });
    expect(sent()?.content).not.toHaveProperty('targetId');
  });

  it.each([
    ['no link', { ...PAGE, url: '' }, { url: ITEM_ERRORS.url }],
    ['a script', { ...PAGE, url: 'javascript:alert(1)' }, { url: ITEM_ERRORS.url }],
    [
      'a server with a query',
      { ...COACH, url: 'https://c.example.org/?a=1' },
      { url: SERVER_URL_ERROR },
    ],
    ['no ID', { ...COACH, targetId: '' }, { targetId: ITEM_ERRORS.targetId }],
    ['a length in words', { ...VIDEO, minutes: 'two' }, { length: ITEM_ERRORS.length }],
    ['no title', { ...PAGE, title: ' ' }, { title: ITEM_ERRORS.title }],
    [
      'a long description',
      { ...PAGE, description: 'x'.repeat(501) },
      { description: ITEM_ERRORS.description },
    ],
  ])('refuses %s and sends nothing', async (_, values, errors) => {
    expect(await addItem(values)).toEqual({ kind: 'invalid', errors });
    expect(addLibraryItem).not.toHaveBeenCalled();
  });

  it('refuses input that is not the form', async () => {
    expect(await addItem({ ...PAGE, owner: 'me' })).toEqual({ kind: 'failed', requestId: null });
    expect(await addItem({ ...PAGE, kind: 'scorm' })).toEqual({ kind: 'failed', requestId: null });
    expect(addLibraryItem).not.toHaveBeenCalled();
  });

  it('puts a refusal of the API on the field it names', async () => {
    vi.mocked(addLibraryItem).mockResolvedValue({
      ok: false,
      kind: 'invalid',
      paths: ['body.content.targetId'],
    });
    expect(await addItem(COACH)).toEqual({
      kind: 'invalid',
      errors: { targetId: ITEM_ERRORS.targetId },
    });
  });

  it('says when no answer came', async () => {
    vi.mocked(addLibraryItem).mockResolvedValue({
      ok: false,
      kind: 'unavailable',
      reason: 'network',
    });
    expect(await addItem(PAGE)).toEqual({ kind: 'unreachable' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
