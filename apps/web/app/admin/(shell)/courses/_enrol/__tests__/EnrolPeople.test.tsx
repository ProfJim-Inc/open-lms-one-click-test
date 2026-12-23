import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import { enrolRoundAction, searchPeopleAction } from '../../_actions/actions';
import { EnrolPeople } from '../EnrolPeople';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../_actions/actions', () => ({
  enrolRoundAction: vi.fn(),
  searchPeopleAction: vi.fn(),
}));

const person = (id: string, name: string, canEnrol = true) => ({
  id,
  name,
  email: `${id}@example.org`,
  canEnrol,
});
const FIRST = [
  person('p1', 'Grace Mbeki'),
  person('p2', 'Tomas Lind'),
  person('p3', 'Old Hand', false),
];

async function open() {
  renderInTheme(<EnrolPeople course={{ id: 'c1', title: 'Price talk' }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Enrol people' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Enrol people in Price talk' }));
  await dialog.findByRole('checkbox', { name: /Grace Mbeki/ });
  return dialog;
}

beforeEach(() => {
  router.refresh.mockReset();
  vi.mocked(searchPeopleAction)
    .mockReset()
    .mockResolvedValue({ kind: 'people', people: FIRST, next: null });
  vi.mocked(enrolRoundAction).mockReset();
});
afterEach(cleanup);

describe('enrolling people', () => {
  it('enrols everyone shown at once, but not a deactivated person', async () => {
    vi.mocked(enrolRoundAction).mockImplementation((_, ids) =>
      Promise.resolve(ids.map((userId) => ({ userId, outcome: 'enrolled' as const }))),
    );
    const dialog = await open();
    expect(dialog.getByRole<HTMLInputElement>('checkbox', { name: /Old Hand/ }).disabled).toBe(
      true,
    );
    fireEvent.click(dialog.getByRole('button', { name: 'Choose everyone shown' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Enrol 2 people' }));
    await waitFor(() => expect(dialog.getByText('2 people enrolled.')).toBeTruthy());
    expect(enrolRoundAction).toHaveBeenCalledWith('c1', ['p1', 'p2']);
    expect(router.refresh).toHaveBeenCalled();
  });

  it('keeps the two buttons together, apart from the count', async () => {
    const dialog = await open();
    const together = dialog.getByRole('button', { name: 'Choose everyone shown' }).parentElement;
    expect(together?.contains(dialog.getByRole('button', { name: 'Clear choices' }))).toBe(true);
    expect(together?.contains(dialog.getByText('Nobody chosen yet'))).toBe(false);
  });

  it('names who was not enrolled and why, and sends only the ones worth trying again', async () => {
    vi.mocked(enrolRoundAction).mockResolvedValueOnce([
      { userId: 'p1', outcome: 'unreachable' },
      { userId: 'p2', outcome: 'gone' },
    ]);
    const dialog = await open();
    fireEvent.click(dialog.getByRole('button', { name: 'Choose everyone shown' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Enrol 2 people' }));
    await dialog.findByText('0 of 2 people enrolled. 2 not enrolled.');
    expect(dialog.getByText('Tomas Lind: the person or the course no longer exists.')).toBeTruthy();
    vi.mocked(enrolRoundAction).mockResolvedValueOnce([{ userId: 'p1', outcome: 'enrolled' }]);
    fireEvent.click(dialog.getByRole('button', { name: 'Try again' }));
    await dialog.findByText('1 of 2 people enrolled. 1 not enrolled.');
    expect(enrolRoundAction).toHaveBeenLastCalledWith('c1', ['p1']);
  });

  it('never chooses people of an earlier search after a search failed', async () => {
    const dialog = await open();
    vi.mocked(searchPeopleAction).mockResolvedValueOnce({ kind: 'unreachable' });
    fireEvent.change(dialog.getByRole('searchbox'), { target: { value: 'sales' } });
    await dialog.findByText(/could not be reached, so nobody is shown/);
    fireEvent.click(dialog.getByRole('button', { name: 'Choose everyone shown' }));
    expect(dialog.queryByRole('button', { name: 'Enrol 2 people' })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Try again' }));
    await dialog.findByRole('checkbox', { name: /Grace Mbeki/ });
    expect(searchPeopleAction).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'sales' }));
  });

  it('keeps who was chosen while the search changes', async () => {
    const dialog = await open();
    fireEvent.click(dialog.getByRole('checkbox', { name: /Grace Mbeki/ }));
    vi.mocked(searchPeopleAction).mockResolvedValue({
      kind: 'people',
      people: [person('p9', 'Zoe Park')],
      next: null,
    });
    fireEvent.change(dialog.getByRole('searchbox'), { target: { value: 'zoe' } });
    fireEvent.click(await dialog.findByRole('checkbox', { name: /Zoe Park/ }));
    expect(dialog.getByRole('button', { name: 'Enrol 2 people' })).toBeTruthy();
  });
});
