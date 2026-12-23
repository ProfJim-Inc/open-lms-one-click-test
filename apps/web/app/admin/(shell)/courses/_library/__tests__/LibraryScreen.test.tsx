import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigation, resetNavigation } from '../../../../../../test/next-navigation';
import { renderInTheme } from '../../../../../../test/render';
import { ITEM_ERRORS } from '../copy';
import { LibraryScreen } from '../LibraryScreen';
import type { LibraryView } from '../load';

const actions = vi.hoisted(() => ({ addItemAction: vi.fn() }));
vi.mock('../actions', () => actions);
vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_cover/defaults', () => ({ DEFAULT_PICTURES: ['/one.webp', '/two.webp'] }));

const HOME = '/admin/courses/library';
const FIRST = { q: null, type: null, after: null, all: false };
type Rows = Extract<LibraryView, { kind: 'rows' }>;
const rows = (changes: Partial<Rows> = {}): LibraryView => ({
  kind: 'rows',
  state: FIRST,
  rows: [
    { id: '1', title: 'Our pricing page', kind: 'link', thumbnailUrl: null },
    {
      id: '2',
      title: 'Sales coach',
      kind: 'coach',
      thumbnailUrl: 'https://img.example.org/a.webp',
    },
  ],
  next: null,
  recovered: false,
  total: 2,
  ...changes,
});
const show = (view: LibraryView, refusedSearch = false) =>
  renderInTheme(<LibraryScreen view={view} refusedSearch={refusedSearch} />);
const button = (name: string) => screen.getByRole('button', { name });
const dialog = () => within(screen.getByRole('dialog', { name: 'Add an item' }));
const openForm = () => userEvent.click(button('Add to library'));
const type = (name: RegExp, value: string) =>
  userEvent.type(dialog().getByRole('textbox', { name }), value);
const send = () => userEvent.click(dialog().getByRole('button', { name: 'Add to library' }));

beforeEach(() => {
  resetNavigation(HOME);
  actions.addItemAction.mockReset();
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe('the library', () => {
  it('is the Library part of the Courses section', () => {
    show(rows());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Library');
    const tabs = within(
      screen.getByRole('tablist', { name: 'Courses, library and learning paths' }),
    );
    expect(tabs.getByRole('tab', { selected: true }).textContent).toBe('Library');
    expect(tabs.getByRole('tab', { name: 'Courses' }).getAttribute('href')).toBe('/admin/courses');
  });

  it('shows each item with a picture, its title and its type', () => {
    show(rows());
    const cards = within(screen.getByRole('list', { name: 'Library' })).getAllByRole('listitem');
    expect(cards.map((card) => card.textContent)).toEqual([
      'Our pricing pageWeb page',
      'Sales coachCoach',
    ]);
    expect(cards[1]?.querySelector('img')?.getAttribute('src')).toBe(
      'https://img.example.org/a.webp',
    );
    expect(cards[0]?.querySelector('img')?.getAttribute('src')).toMatch(/^\/(one|two)\.webp$/);
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  it('asks for all of them, and pages through them', async () => {
    const { rerender } = show(rows({ next: 'n1', total: 57 }));
    await userEvent.click(button('Show all 57'));
    expect(navigation.push).toHaveBeenCalledWith(`${HOME}?show=all`, { scroll: false });
    const all = { ...FIRST, all: true };
    rerender(<LibraryScreen view={rows({ state: all, next: 'n1', total: 57 })} />);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Library items' }));
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
    expect(screen.getByText('57 items')).toBeTruthy();
    await userEvent.click(button('Next'));
    expect(navigation.push).toHaveBeenLastCalledWith(`${HOME}?show=all&after=n1`, {
      scroll: false,
    });
  });

  it('shows, not only to screen readers, that a short search needs Enter', () => {
    show(rows());
    const hint = screen.getByText(/Press Enter to search with fewer/);
    expect(getComputedStyle(hint).position).not.toBe('absolute');
  });

  it('searches as you type and filters by type', async () => {
    show(rows());
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search the library' }), 'price');
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith(`${HOME}?q=price`, { scroll: false }),
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Type' }));
    await userEvent.click(screen.getByRole('option', { name: 'Roleplay' }));
    expect(navigation.push).toHaveBeenCalledWith(`${HOME}?q=price&type=roleplay`, {
      scroll: false,
    });
  });

  it('says when it is empty, and when nothing matches', () => {
    show(rows({ rows: [], total: 0 }));
    expect(screen.getByText('Nothing in the library yet')).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
    cleanup();
    show(rows({ rows: [], total: 0, state: { ...FIRST, type: 'video' } }));
    expect(screen.getByText('Nothing matches that search')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Type' })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Clear search and filters' }).getAttribute('href'),
    ).toBe(HOME);
  });

  it('says why it could not be loaded, and when an address was put right', () => {
    const problem = { kind: 'unavailable', reason: 'network' } as const;
    show({ kind: 'problem', state: FIRST, problem, total: 0 });
    expect(screen.getByRole('alert').textContent).toContain('We could not reach the server');
    cleanup();
    show(rows(), true);
    expect(screen.getByText(/everything is shown/)).toBeTruthy();
  });
});

describe('adding an item', () => {
  it('adds a web page, says so and closes', async () => {
    actions.addItemAction.mockResolvedValue({ kind: 'added', title: 'Price talk' });
    show(rows());
    await openForm();
    await type(/^Link/, 'https://learn.example.org/p');
    await type(/^Title/, 'Price talk');
    await send();
    expect(actions.addItemAction).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'link',
        url: 'https://learn.example.org/p',
        title: 'Price talk',
      }),
    );
    expect(await screen.findByText('Price talk is in the library.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it('clears a search that could hide the new item', async () => {
    actions.addItemAction.mockResolvedValue({ kind: 'added', title: 'Price talk' });
    show(rows({ state: { ...FIRST, q: 'coach' } }));
    await openForm();
    await type(/^Link/, 'https://learn.example.org/p');
    await type(/^Title/, 'Price talk');
    await send();
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith(HOME));
  });

  it('asks a coach for its ID and a video for its length', async () => {
    show(rows());
    await openForm();
    expect(dialog().queryByRole('textbox', { name: /^ID/ })).toBeNull();
    await userEvent.click(dialog().getByRole('button', { name: 'Coach' }));
    expect(dialog().getByRole('textbox', { name: /^ID/ })).toBeTruthy();
    await userEvent.click(dialog().getByRole('button', { name: 'Video' }));
    expect(dialog().queryByRole('textbox', { name: /^ID/ })).toBeNull();
    expect(dialog().getByRole('textbox', { name: 'Minutes' })).toBeTruthy();
  });

  it('says what is wrong and goes to the first wrong field; a new type starts clean', async () => {
    show(rows());
    await openForm();
    await send();
    expect(dialog().getByText(ITEM_ERRORS.url)).toBeTruthy();
    expect(dialog().getByText(ITEM_ERRORS.title)).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(dialog().getByRole('textbox', { name: /^Link/ })),
    );
    expect(actions.addItemAction).not.toHaveBeenCalled();
    await userEvent.click(dialog().getByRole('button', { name: 'Video' }));
    expect(dialog().queryByText(ITEM_ERRORS.url)).toBeNull();
  });

  it('keeps what was typed when it could not be sent', async () => {
    actions.addItemAction.mockRejectedValue(new Error('offline'));
    show(rows());
    await openForm();
    await type(/^Link/, 'https://learn.example.org/p');
    await type(/^Title/, 'Price talk');
    await send();
    expect(await dialog().findByText(/could not be reached/)).toBeTruthy();
    expect(dialog().getByRole<HTMLInputElement>('textbox', { name: /^Title/ }).value).toBe(
      'Price talk',
    );
  });
});
