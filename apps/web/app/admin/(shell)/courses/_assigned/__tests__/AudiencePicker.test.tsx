import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anId } from '../../../../../../test/org-units';
import { namesBefore, pageOf } from '../../../../../../test/pages';
import { pickFromLaterPage } from '../../../../../../test/picker';
import { renderInTheme } from '../../../../../../test/render';
import { findAudiencesAction } from '../../_actions/actions';
import type { Audience, AudiencePlaces } from '../../_actions/assign';
import { AudiencePicker } from '../AudiencePicker';
import { useAudiencePages } from '../useAudiencePages';

vi.mock('../../_actions/actions', () => ({ findAudiencesAction: vi.fn() }));

const group = (name: string): Audience => ({ kind: 'group', id: anId(), name, memberCount: 1 });
const team = (name: string): Audience => ({
  kind: 'unit',
  id: anId(),
  name,
  unitKind: 'team',
  path: '',
});
const action = vi.mocked(findAudiencesAction);
const PICKER = { button: /^Group or team/, search: 'Search groups and teams', find: action };

function serve(groups: Audience[], units: Audience[]): void {
  const read = (all: Audience[], place: AudiencePlaces['groups']) =>
    place === 'skip' ? { items: [], next: null } : pageOf(all, place.after);
  action.mockImplementation(async (_text, from) => {
    const places = from as AudiencePlaces;
    return { kind: 'found', groups: read(groups, places.groups), units: read(units, places.units) };
  });
}

/** The names on every page, turning pages until there is no next one. */
async function everyPage(): Promise<string[][]> {
  const { loadPage } = renderHook(() => useAudiencePages()).result.current;
  const { signal } = new AbortController();
  const pages: string[][] = [];
  for (let more = true; more;) {
    const page = await loadPage({ query: 'a', page: pages.length + 1, pageSize: 20, signal });
    pages.push(page.options.map(({ label }) => label));
    more = page.hasMore;
  }
  return pages;
}

beforeEach(() => {
  action.mockReset();
});
afterEach(cleanup);

describe('picking a group or team', () => {
  it.each([
    ['group', group, team],
    ['team', team, group],
  ])(
    'reaches a %s whose exact name sorts after more than 20 other matches of both kinds',
    async (_kind, wanted, other) => {
      const names = namesBefore('Sales', 50);
      const target = wanted('Sales');
      const same = [...names.filter((_, n) => n % 2 === 0).map(wanted), target];
      const others = names.filter((_, n) => n % 2 === 1).map(other);
      serve(
        ...((target.kind === 'group' ? [same, others] : [others, same]) as [
          Audience[],
          Audience[],
        ]),
      );
      const onPick = vi.fn();
      renderInTheme(<AudiencePicker picked={null} disabled={false} onPick={onPick} />);
      await pickFromLaterPage(PICKER, 'Sales', 2);
      expect(onPick).toHaveBeenCalledWith(target);
    },
  );
});

describe('groups and teams page by page', () => {
  const names = namesBefore('Sales', 100);

  it.each([
    ['taking turns', (n: number) => n % 2 === 0],
    ['all the groups first', (n: number) => n < 50],
    ['all the teams first', (n: number) => n >= 50],
    ['only a few groups', (n: number) => n % 33 === 0],
    ['no groups', () => false],
    ['no teams', () => true],
  ])('shows each once, in order, 20 to a page: %s', async (_how, isGroup) => {
    serve(
      names.filter((_, n) => isGroup(n)).map(group),
      names.filter((_, n) => !isGroup(n)).map(team),
    );
    const pages = await everyPage();
    expect(pages.flat()).toEqual(names);
    expect(pages.map((page) => page.length)).toEqual([20, 20, 20, 20, 20]);
  });

  it('leaves nothing out where the API orders names its own way', async () => {
    const groups = names.filter((_, n) => n % 3 === 0).reverse();
    const teams = names.filter((_, n) => n % 3 !== 0);
    serve(groups.map(group), teams.map(team));
    expect((await everyPage()).flat().sort()).toEqual(names);
  });

  it('reads a page again after it failed', async () => {
    serve(names.slice(0, 30).map(group), []);
    const { loadPage } = renderHook(() => useAudiencePages()).result.current;
    const asked = { query: '', pageSize: 20, signal: new AbortController().signal };
    await loadPage({ ...asked, page: 1 });
    action.mockResolvedValueOnce({ kind: 'failed' });
    await expect(loadPage({ ...asked, page: 2 })).rejects.toThrow();
    const again = await loadPage({ ...asked, page: 2 });
    expect(again.options.map(({ label }) => label)).toEqual(names.slice(20, 30));
    expect(again.hasMore).toBe(false);
  });
});
