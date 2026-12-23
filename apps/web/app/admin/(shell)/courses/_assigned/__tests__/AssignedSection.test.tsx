import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import {
  assignCourseAction,
  countAssignmentAction,
  findAudiencesAction,
  unassignCourseAction,
} from '../../_actions/actions';
import type { CountResult } from '../../_actions/assign';
import { AssignedSection, type AssignedSectionProps } from '../AssignedSection';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../_actions/actions', () => ({
  assignCourseAction: vi.fn(),
  countAssignmentAction: vi.fn(),
  findAudiencesAction: vi.fn(),
  unassignCourseAction: vi.fn(),
}));

const CLUB = { kind: 'group', id: 'g1', name: 'Book club', memberCount: 3 } as const;
const SALES = { kind: 'unit', id: 'u1', name: 'Sales', unitKind: 'division', path: '' } as const;
const row = (n: number) => ({ id: `r${n}`, name: `Group ${n}`, caption: 'Group' });
const counted = (people: number, alreadyEnrolled = 0): CountResult => ({
  kind: 'counted',
  people,
  alreadyEnrolled,
  wouldEnrol: people - alreadyEnrolled,
});
const OPEN = 'Assign';
const HEADING = 'Assign to a group or team';

const show = (changes: Partial<AssignedSectionProps> = {}) =>
  renderInTheme(
    <AssignedSection
      courseId="c1"
      view={{ kind: 'assigned', rows: [row(1)], more: false }}
      canAssign
      {...changes}
    />,
  );
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const dialog = () => within(screen.getByRole('dialog', { name: HEADING }));
const save = () => dialog().getByRole<HTMLButtonElement>('button', { name: 'Assign' });

async function pick(name: RegExp) {
  fireEvent.click(dialog().getByRole('button', { name: /Group or team/ }));
  fireEvent.click(await screen.findByRole('option', { name }));
}
async function openAndPick(name: RegExp) {
  show();
  click(OPEN);
  await pick(name);
}

beforeEach(() => {
  router.refresh.mockReset();
  vi.mocked(assignCourseAction).mockReset().mockResolvedValue({ kind: 'assigned', created: true });
  vi.mocked(countAssignmentAction).mockReset().mockResolvedValue(counted(3, 1));
  vi.mocked(findAudiencesAction).mockReset();
  vi.mocked(findAudiencesAction).mockResolvedValue({
    kind: 'found',
    groups: { items: [CLUB], next: null },
    units: { items: [SALES], next: null },
  });
  vi.mocked(unassignCourseAction).mockReset().mockResolvedValue({ kind: 'done' });
});
afterEach(cleanup);

describe('the groups and teams of a course', () => {
  it('says so when there are none', () => {
    show({ view: { kind: 'assigned', rows: [], more: false } });
    expect(screen.getByText('No group or team has this course yet.')).toBeTruthy();
  });

  it('shows the first few, and the rest when asked', () => {
    show({
      view: { kind: 'assigned', rows: Array.from({ length: 8 }, (_, n) => row(n)), more: false },
    });
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    click('Show all 8');
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  it('offers no assigning to someone who cannot search for groups', () => {
    show({ canAssign: false });
    expect(screen.queryByRole('button', { name: OPEN })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove: Group 1' })).toBeTruthy();
  });

  it('says why they cannot be shown, with a way to ask again', () => {
    show({ view: { kind: 'problem', problem: { kind: 'forbidden' } } });
    expect(screen.getByText(/You can no longer see which groups and teams/)).toBeTruthy();
    click('Reload');
    expect(router.refresh).toHaveBeenCalled();
  });
});

describe('assigning to a group or team', () => {
  it('says how many people get it before it saves, then says it is done', async () => {
    await openAndPick(/Book club/);
    await screen.findByText('2 people will get this course. 1 more has it already.');
    expect(assignCourseAction).not.toHaveBeenCalled();
    expect(dialog().queryByRole('checkbox')).toBeNull();
    fireEvent.click(save());
    await screen.findByText('Book club now has this course.');
    expect(assignCourseAction).toHaveBeenCalledWith('c1', { kind: 'group', groupId: 'g1' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.refresh).toHaveBeenCalled();
  });

  it('counts a team again without the teams below it, and saves that choice', async () => {
    await openAndPick(/Sales/);
    await screen.findByText(/2 people will get/);
    vi.mocked(countAssignmentAction).mockResolvedValue(counted(0));
    fireEvent.click(dialog().getByRole('checkbox', { name: 'Include the teams below it' }));
    await screen.findByText(/Nobody is in it yet/);
    fireEvent.click(save());
    const alone = { kind: 'unit', orgUnitId: 'u1', includeDescendants: false };
    await waitFor(() => expect(assignCourseAction).toHaveBeenCalledWith('c1', alone));
    expect(countAssignmentAction).toHaveBeenLastCalledWith('c1', alone);
  });

  it('cannot be saved while counting, and never shows the count of an earlier choice', async () => {
    const answers: ((result: CountResult) => void)[] = [];
    vi.mocked(countAssignmentAction).mockImplementation(
      () => new Promise((resolve) => answers.push(resolve)),
    );
    await openAndPick(/Sales/);
    expect(dialog().getByText('Counting people')).toBeTruthy();
    expect(save().disabled).toBe(true);
    fireEvent.click(dialog().getByRole('checkbox'));
    await act(async () => answers[1]?.(counted(7)));
    await act(async () => answers[0]?.(counted(99)));
    expect(screen.getByText('7 people will get this course.')).toBeTruthy();
    expect(save().disabled).toBe(false);
  });

  it('says when people could not be counted, and counts again when asked', async () => {
    vi.mocked(countAssignmentAction).mockRejectedValueOnce(new Error('network'));
    await openAndPick(/Book club/);
    await screen.findByText(/people could not be counted/);
    expect(save().disabled).toBe(true);
    fireEvent.click(dialog().getByRole('button', { name: 'Try again' }));
    await screen.findByText(/2 people will get/);
  });

  it('keeps the choice when saving gets no answer, and says it is safe to try again', async () => {
    vi.mocked(assignCourseAction).mockResolvedValueOnce({ kind: 'unreachable' });
    await openAndPick(/Book club/);
    await screen.findByText(/2 people will get/);
    fireEvent.click(save());
    await screen.findByText(/safe to try again/);
    expect(router.refresh).not.toHaveBeenCalled();
    vi.mocked(assignCourseAction).mockResolvedValueOnce({ kind: 'assigned', created: false });
    fireEvent.click(save());
    await screen.findByText('Book club had this course already, so nothing changed.');
  });

  it('reads the page again on leaving when a save got no answer, and not otherwise', async () => {
    await openAndPick(/Book club/);
    await screen.findByText(/2 people will get/);
    fireEvent.click(dialog().getByRole('button', { name: 'Cancel' }));
    expect(router.refresh).not.toHaveBeenCalled();
    vi.mocked(assignCourseAction).mockRejectedValueOnce(new Error('network'));
    click(OPEN);
    await pick(/Book club/);
    await screen.findByText(/2 people will get/);
    fireEvent.click(save());
    await screen.findByText(/safe to try again/);
    fireEvent.click(dialog().getByRole('button', { name: 'Cancel' }));
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['gone', /no longer exists/],
    ['forbidden', /You can no longer do this/],
    ['conflict', /Another change was being made/],
  ] as const)('says why it was not saved: %s', async (kind, text) => {
    vi.mocked(assignCourseAction).mockResolvedValue({ kind });
    await openAndPick(/Book club/);
    await screen.findByText(/2 people will get/);
    fireEvent.click(save());
    expect((await screen.findByText(text)).closest('[role="alert"]')).toBeTruthy();
  });
});

describe('taking the course from a group or team', () => {
  const confirm = () =>
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );

  it('asks first, and says who loses it and what is kept', async () => {
    show();
    click('Remove: Group 1');
    expect(screen.getByText(/only through Group 1 can no longer open it/)).toBeTruthy();
    expect(unassignCourseAction).not.toHaveBeenCalled();
    confirm();
    await screen.findByText('Group 1 no longer has this course.');
    expect(unassignCourseAction).toHaveBeenCalledWith('c1', 'r1');
    expect(router.refresh).toHaveBeenCalled();
  });

  it('claims nothing when it was refused', async () => {
    vi.mocked(unassignCourseAction).mockResolvedValue({ kind: 'conflict' });
    show();
    click('Remove: Group 1');
    confirm();
    await screen.findByText(/Another change was being made/);
    expect(screen.queryByText(/no longer has this course/)).toBeNull();
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
