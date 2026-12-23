import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_FACTS } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { listHref, parseListState, toApiQuery, type ListState } from '../list-state';
import type { ListView } from '../load';
import { PeopleScreen } from '../PeopleScreen';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/admin/people',
}));

const FIRST: ListState = { q: null, status: null, role: null, after: null };
const view = (state: ListState = FIRST): ListView => ({
  kind: 'people',
  state,
  people: [
    {
      id: '11111111-1111-4111-8111-111111111102',
      name: null,
      email: 'ben.carter@example.org',
      status: 'invited',
      roles: [],
      invitable: true,
      invite: null,
      ...NO_FACTS,
    },
  ],
  next: null,
  recovered: false,
});
const show = (state?: ListState) =>
  renderInTheme(<PeopleScreen title="Your people" view={view(state)} invite={null} />);
const HIDDEN = { hidden: true };
const roleChoices = () => within(screen.getByRole('group', { name: 'Role', ...HIDDEN }));

beforeEach(() => Object.values(router).forEach((mock) => mock.mockReset()));
afterEach(cleanup);

describe('the address of a list of learners', () => {
  it('is read from the address', () => {
    expect(parseListState({ role: 'none' }).role).toBe('none');
  });

  it('is written back the same', () => {
    expect(listHref({ ...FIRST, role: 'none' })).toBe('/admin/people?role=none');
  });

  it('asks the API for people who hold no role', () => {
    expect(toApiQuery({ ...FIRST, role: 'none' })).toBe('role=none&limit=50');
  });
});

describe('filtering to learners', () => {
  it('is the last choice, after every role, where the choices sit side by side', () => {
    show();
    const labels = roleChoices()
      .getAllByRole('button', HIDDEN)
      .map((option) => option.textContent);
    expect(labels.at(-1)).toBe('Learners');
    expect(labels).toHaveLength(7);
  });

  it('asks for people who hold no role', async () => {
    show();
    await userEvent.click(roleChoices().getByRole('button', { name: 'Learners', ...HIDDEN }));
    expect(router.push).toHaveBeenCalledWith('/admin/people?role=none', { scroll: false });
  });

  it('is a choice in the list a narrow screen shows, too', async () => {
    show();
    await userEvent.click(screen.getByRole('combobox', { name: 'Role' }));
    await userEvent.click(screen.getByRole('option', { name: 'Learner' }));
    expect(router.push).toHaveBeenCalledWith('/admin/people?role=none', { scroll: false });
  });

  it('is marked as chosen when the address asks for it', () => {
    show({ ...FIRST, role: 'none' });
    const chosen = roleChoices().getByRole('button', { name: 'Learners', ...HIDDEN });
    expect(chosen.getAttribute('aria-pressed')).toBe('true');
  });
});
