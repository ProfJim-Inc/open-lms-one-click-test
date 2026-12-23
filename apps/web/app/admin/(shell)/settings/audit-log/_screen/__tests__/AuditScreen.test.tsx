import type { AuditEvent } from '@open-lms/contracts';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anAuditEvent } from '../../../../../../../test/audit';
import { aPerson, PERSON_ID } from '../../../../../../../test/people';
import { renderInTheme } from '../../../../../../../test/render';
import { findPeopleAction } from '../../../../people/_pick/actions';
import { NO_FILTERS, type AuditState } from '../../_state/address';
import type { AuditView } from '../../_state/load';
import { AuditScreen } from '../AuditScreen';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../../../people/_pick/actions', () => ({ findPeopleAction: vi.fn() }));

const NO_NAMES = { who: null, about: null };
const recordsView = (
  records: AuditEvent[],
  changes: Partial<AuditState> = {},
  next: string | null = null,
): AuditView => ({
  kind: 'records',
  state: { ...NO_FILTERS, ...changes },
  names: NO_NAMES,
  records,
  units: { u1: 'Sales' },
  next,
  recovered: false,
});
const show = (view: AuditView) => renderInTheme(<AuditScreen view={view} />);
const click = (element: HTMLElement) => userEvent.click(element);
const table = () => within(screen.getByRole('table', { name: 'Audit records' }));
const lastPush = (): URL => new URL(String(router.push.mock.lastCall?.[0]), 'http://page');

beforeEach(() => {
  vi.mocked(findPeopleAction).mockReset();
  Object.values(router).forEach((mock) => mock.mockReset());
});
afterEach(cleanup);

describe('the records', () => {
  it('names the team or division a role is in', () => {
    const details = { role: 'manager', unitId: 'u1' };
    show(recordsView([anAuditEvent({ action: 'unit.role_given', details })]));
    expect(screen.getAllByText('Where: Sales')).not.toHaveLength(0);
  });

  it('names who, what and the details, with links to people', () => {
    show(recordsView([anAuditEvent()]));
    const row = within(table().getAllByRole('row')[1] as HTMLElement);
    expect(row.getByRole('link', { name: 'Maria Santos' })).toBeTruthy();
    expect(row.getByRole('link', { name: 'Farid Haddad' }).getAttribute('href')).toBe(
      `/admin/people/${PERSON_ID}`,
    );
    expect(row.getByText('Gave a role')).toBeTruthy();
    expect(row.getByText('Role: Creator')).toBeTruthy();
  });

  it('says how someone who is gone stands today, without a dead link', () => {
    const subject = {
      type: 'person',
      id: PERSON_ID,
      name: 'Rosa Lind',
      status: 'removed',
    } as const;
    show(recordsView([anAuditEvent({ subject, action: 'person.removed', details: {} })]));
    // Written in two columns, one of which each width hides. A journey checks that it shows once.
    expect(table().getAllByText('Removed by directory')).toHaveLength(2);
    expect(table().queryByRole('link', { name: 'Rosa Lind' })).toBeNull();
  });

  it('keeps the exact moment, and shows it on the reader\u2019s clock', () => {
    show(recordsView([anAuditEvent()]));
    const time = table().getByText(/1 Dec/);
    expect(time.getAttribute('datetime')).toBe('2026-12-01T09:30:00.123456Z');
    expect(time.textContent).not.toContain('UTC');
  });

  it('pages to older records, and to the first page when the way back is not known', async () => {
    show(recordsView([anAuditEvent()], { group: 'roles', after: 'c1' }, 'c2'));
    await click(screen.getByRole('button', { name: 'Next' }));
    expect(lastPush().search).toBe('?group=roles&after=c2');
    cleanup();
    show(recordsView([anAuditEvent()], { group: 'roles', after: 'c1' }, 'c2'));
    await click(screen.getByRole('button', { name: 'First page' }));
    expect(lastPush().search).toBe('?group=roles');
  });

  it('draws no paging for a log of one page', () => {
    show(recordsView([anAuditEvent()]));
    expect(screen.getByText('1 record on this page')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });
});

describe('the filters', () => {
  it('starts again at the first page when a filter changes', async () => {
    show(recordsView([anAuditEvent()], { after: 'c1' }));
    await click(screen.getByRole('combobox', { name: /^Actions/ }));
    await click(screen.getByRole('option', { name: 'Roles' }));
    expect(lastPush().search).toBe('?group=roles');
  });

  it('offers the directory sync as the one who made the change', async () => {
    show(recordsView([anAuditEvent()]));
    await click(screen.getByRole('button', { name: /^Who made the change/ }));
    await click(await screen.findByRole('option', { name: 'Directory sync' }));
    expect(lastPush().search).toBe('?who=directory');
  });

  it('finds the person a change was made to', async () => {
    vi.mocked(findPeopleAction).mockResolvedValue({
      kind: 'found',
      items: [aPerson()],
      next: null,
    });
    show(recordsView([anAuditEvent()]));
    await click(screen.getByRole('button', { name: /^Changes made to/ }));
    expect(screen.queryByRole('option', { name: 'Directory sync' })).toBeNull();
    await userEvent.type(screen.getByRole('combobox', { name: 'Find a person' }), 'far');
    await click(await screen.findByRole('option', { name: /Farid Haddad/ }));
    expect(lastPush().search).toBe(`?about=${PERSON_ID}`);
  });

  it('can be cleared once one is set', () => {
    const { unmount } = show(recordsView([]));
    expect(screen.queryByRole('link', { name: 'Clear filters' })).toBeNull();
    unmount();
    show(recordsView([anAuditEvent()], { group: 'roles' }));
    expect(screen.getByRole('link', { name: 'Clear filters' }).getAttribute('href')).toBe(
      '/admin/settings/audit-log',
    );
  });
});

describe('a log with nothing to show', () => {
  it.each([
    [{}, 'Nothing recorded yet'],
    [{ group: 'roles' }, 'No records match'],
    [{ after: 'c9' }, 'No older records'],
  ] as const)('says why for %j', (changes, title) => {
    show(recordsView([], changes));
    expect(screen.getByText(title)).toBeTruthy();
  });

  it('offers the last seven days when the search was stopped, with the other filters kept', async () => {
    const state = { ...NO_FILTERS, group: 'roles' } as const;
    show({ kind: 'problem', state, names: NO_NAMES, problem: { kind: 'too_broad' } });
    expect(screen.getByText('That search takes too long')).toBeTruthy();
    await click(screen.getByRole('button', { name: 'Show the last 7 days' }));
    const { searchParams } = lastPush();
    expect(searchParams.get('group')).toBe('roles');
    const days =
      Date.parse(searchParams.get('to') ?? '') - Date.parse(searchParams.get('from') ?? '');
    expect(Math.round(days / 86_400_000)).toBe(7);
  });

  it('offers no shorter time when the stopped search was of a week already', () => {
    const week = { from: '2026-12-01T00:00:00.000Z', to: '2026-12-08T00:00:00.000Z' };
    show({
      kind: 'problem',
      state: { ...NO_FILTERS, ...week },
      names: NO_NAMES,
      problem: { kind: 'too_broad' },
    });
    expect(screen.getByText(/Choose one day, one kind of action, or one person/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show the last 7 days' })).toBeNull();
  });

  it('puts the keyboard on the records once the way out was used', async () => {
    const state = NO_FILTERS;
    const { rerender } = show({
      kind: 'problem',
      state,
      names: NO_NAMES,
      problem: { kind: 'too_broad' },
    });
    await click(screen.getByRole('button', { name: 'Show the last 7 days' }));
    rerender(<AuditScreen view={recordsView([anAuditEvent()])} />);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Audit records' }));
  });

  it.each([
    [{ kind: 'forbidden' }, 'You can no longer see audit records'],
    [{ kind: 'unavailable', reason: 'network' }, 'We could not reach the server'],
    [{ kind: 'session' }, 'Your sign-in has changed'],
  ] as const)('says what is wrong for %j', (problem, title) => {
    show({ kind: 'problem', state: NO_FILTERS, names: NO_NAMES, problem });
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('gives support a reference when it has one', () => {
    const problem = { kind: 'error', requestId: 'ref-123' } as const;
    show({ kind: 'problem', state: NO_FILTERS, names: NO_NAMES, problem });
    expect(screen.getByText('ref-123')).toBeTruthy();
  });
});
