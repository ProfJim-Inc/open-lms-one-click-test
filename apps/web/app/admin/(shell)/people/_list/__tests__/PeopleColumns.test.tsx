import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_FACTS } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { ListResults } from '../ListResults';
import type { Learning, PersonRow } from '../load';

vi.mock('../../_actions/invite-actions', () => ({
  resendInviteAction: vi.fn(),
  cancelInviteAction: vi.fn(),
}));

const PRIYA: PersonRow = {
  id: '11111111-1111-4111-8111-111111111101',
  name: 'Priya Raman',
  email: 'priya.raman@example.org',
  status: 'active',
  roles: [],
  invitable: false,
  invite: null,
  ...NO_FACTS,
};
const show = (...people: PersonRow[]) =>
  renderInTheme(<ListResults people={people} busy={false} invites={null} />);
const table = () => within(screen.getByRole('table', { name: 'People' }));
const headers = () =>
  table()
    .getAllByRole('columnheader')
    .map((cell) => cell.textContent);
const cells = () => {
  const [, row] = table().getAllByRole('row');
  const [, team, , courses, active] = within(row as HTMLElement).getAllByRole('cell');
  return { team, courses, active };
};
const phoneRow = () =>
  within(screen.getByRole('list', { name: 'People', hidden: true })).getByRole('link', {
    hidden: true,
  });
const justNow = () => ({ at: new Date().toISOString(), day: 'Today' });
const learning = (changes: Partial<Learning>): Pick<PersonRow, 'learning'> => ({
  learning: { ...NO_FACTS.learning, ...changes },
});

afterEach(cleanup);

describe('the columns of the people table', () => {
  it('are those of the design, in its order', () => {
    show(PRIYA);
    expect(headers()).toEqual(['Name', 'Team', 'Role and team', 'Courses done', 'Last active']);
  });

  it('say only the status to a viewer who may not see how people learn', () => {
    show({ ...PRIYA, learning: null });
    expect(headers()).toEqual(['Name', 'Team', 'Role and team', 'Status']);
    expect(table().getByText('Active')).toBeTruthy();
    expect(phoneRow().textContent).toBe('PRPriya RamanActivepriya.raman@example.orgLearner');
  });
});

describe('the team', () => {
  it.each([
    [['Sales'], 0, 'Sales'],
    [['Sales', 'Support'], 0, 'Sales, Support'],
    [['Finance', 'Sales', 'Support'], 2, 'Finance, Sales, Support and 2 more'],
    [[], 0, 'No team'],
  ])('%j and %d more reads as %s', (names, more, text) => {
    show({ ...PRIYA, teams: { names, more } });
    expect(cells().team?.textContent).toBe(text);
  });

  it('follows the role on a phone, and is left out when there is none', () => {
    show({ ...PRIYA, teams: { names: ['Sales'], more: 0 } });
    expect(phoneRow().textContent).toContain('Learner ·\u00a0Sales');
    cleanup();
    show(PRIYA);
    expect(phoneRow().textContent).not.toContain('No team');
  });
});

describe('courses done', () => {
  it('are a number and a bar of the same share', () => {
    show({ ...PRIYA, ...learning({ given: 4, done: 3 }) });
    expect(cells().courses?.textContent).toBe('3 of 4');
    expect(cells().courses?.querySelector<HTMLElement>('i')?.style.width).toBe('75%');
  });

  it('say what is counted on a phone, where no column does', () => {
    show({ ...PRIYA, ...learning({ given: 4, done: 3 }) });
    expect(phoneRow().textContent).toContain('3 of 4 courses done');
  });

  it('draw no empty bar for a person with no courses', () => {
    show(PRIYA);
    expect(cells().courses?.textContent).toBe('No courses');
    expect(cells().courses?.querySelector('i')).toBeNull();
  });
});

describe('last active', () => {
  it('is a day, with the exact time for machines', () => {
    const lastActive = justNow();
    show({ ...PRIYA, ...learning({ lastActive }) });
    expect(cells().active?.textContent).toBe('Today');
    expect(cells().active?.querySelector('time')?.dateTime).toBe(lastActive.at);
    expect(phoneRow().textContent).toContain('Last active Today');
  });

  it('is "Not started" for a person who never opened a course', () => {
    show(PRIYA);
    expect(cells().active?.textContent).toBe('Not started');
  });

  it('gives way to the status of a person who still has an invite', () => {
    const invite = { text: 'Invited 3 days ago', exact: 'Sent 18 Dec 2026', problem: false };
    show({ ...PRIYA, status: 'invited', invitable: true, invite });
    expect(cells().active?.textContent).toBe('AddedInvited 3 days ago');
  });

  it('stays under the status of a person who was deactivated', () => {
    show({ ...PRIYA, status: 'deactivated', ...learning({ lastActive: justNow() }) });
    expect(cells().active?.textContent).toBe('DeactivatedToday');
  });
});
