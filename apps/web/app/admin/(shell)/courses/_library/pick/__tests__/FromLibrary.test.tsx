import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../../test/render';
import type { FindResult, LibraryPick } from '../find-items';
import { FromLibrary } from '../FromLibrary';

const actions = vi.hoisted(() => ({ findItemsAction: vi.fn() }));
vi.mock('../actions', () => actions);
vi.mock('../../../_cover/defaults', () => ({ DEFAULT_PICTURES: ['/one.webp'] }));

const pick = (id: string, title: string): LibraryPick => ({
  id,
  title,
  description: null,
  content: { kind: 'link', url: `https://example.org/${id}`, completionRule: 'on_confirm' },
  thumbnailUrl: null,
});
const SALES = pick('1', 'Sales guide');
const MANAGER = pick('2', 'Manager guide');
const found = (items: LibraryPick[], next: string | null = null): FindResult => ({
  kind: 'found',
  items,
  next,
});
const answers = (...results: FindResult[]) =>
  results.forEach((result) => actions.findItemsAction.mockResolvedValueOnce(result));
const show = () => {
  const onAdd = vi.fn();
  renderInTheme(<FromLibrary onAdd={onAdd} />);
  return onAdd;
};
const list = () => screen.findByRole('list', { name: 'Library items' });
const rows = async () =>
  within(await list())
    .getAllByRole('listitem')
    .map((row) => row.textContent);
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const type = (text: string) =>
  userEvent.type(screen.getByRole('searchbox', { name: 'Search the library' }), text);

beforeEach(() => void actions.findItemsAction.mockReset());
afterEach(cleanup);

describe('the From library tab', () => {
  it('shows the library and hands the chosen item to the popup', async () => {
    answers(found([SALES, MANAGER]));
    const onAdd = show();
    expect(await rows()).toEqual(['Sales guideWeb pageAdd', 'Manager guideWeb pageAdd']);
    await press('Add Manager guide');
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(MANAGER);
  });

  it('says that it is loading, for everyone to see', async () => {
    let answer: (result: FindResult) => void = () => undefined;
    actions.findItemsAction.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    show();
    const lines = screen.getAllByText('Loading the library.');
    expect(lines.map((line) => line.getAttribute('role') ?? 'shown')).toEqual(['shown', 'status']);
    answer(found([SALES]));
    expect(await rows()).toHaveLength(1);
    expect(screen.queryByText('Loading the library.')).toBeNull();
  });

  it('searches as you type', async () => {
    answers(found([SALES, MANAGER]), found([SALES]));
    show();
    await list();
    await type('sales');
    await waitFor(async () => expect(await rows()).toHaveLength(1));
    expect(actions.findItemsAction).toHaveBeenLastCalledWith({ search: 'sales' });
  });

  it('shows more, and moves focus to the list when there is no more', async () => {
    answers(found([SALES], 'n1'), found([MANAGER]));
    show();
    await press('Show more');
    await waitFor(async () => expect(await rows()).toHaveLength(2));
    expect(actions.findItemsAction).toHaveBeenLastCalledWith({ cursor: 'n1' });
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    expect(document.activeElement).toBe(await list());
  });

  it('says when the library is empty, and when nothing was found', async () => {
    answers(found([]), found([]));
    show();
    expect(await screen.findByText(/Nothing in the library yet/)).toBeTruthy();
    await type('zebra');
    expect(await screen.findByText(/Nothing found/)).toBeTruthy();
  });

  it('keeps the items when only the next page failed, and asks for that page again', async () => {
    answers(found([SALES], 'n1'), { kind: 'unreachable' }, found([MANAGER]));
    show();
    await press('Show more');
    expect((await screen.findByRole('alert')).textContent).toContain('could not be reached');
    expect(await rows()).toHaveLength(1);
    await press('Try again');
    await waitFor(async () => expect(await rows()).toHaveLength(2));
    expect(actions.findItemsAction).toHaveBeenLastCalledWith({ cursor: 'n1' });
  });

  it('does not let a slow answer replace a later one', async () => {
    let late: (result: FindResult) => void = () => undefined;
    actions.findItemsAction.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
    answers(found([SALES]));
    show();
    await type('sales');
    expect(await rows()).toHaveLength(1);
    late(found([SALES, MANAGER]));
    await Promise.resolve();
    expect(await rows()).toHaveLength(1);
  });
});
