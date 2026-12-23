import type { ImportCheckResponse, ImportRow, ImportSignInCode } from '@open-lms/contracts';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import * as C from '../../_copy/import-code';
import { CodeSteps } from '../CodeSteps';
import { saveCsv } from '../csv-file';

vi.mock('../csv-file', async (original) => ({
  ...(await original<object>()),
  saveCsv: vi.fn(),
}));

const row = (email: string, role: string, changes: Partial<ImportRow> = {}): ImportRow => ({
  line: 2,
  email,
  displayName: '',
  team: '',
  role,
  outcome: 'new',
  ...changes,
});
const aCheck = (rows: ImportRow[], rowsLeftOut = 0): ImportCheckResponse => ({
  counts: { new: rows.length + rowsLeftOut, existing: 0, refused: 0 },
  encoding: 'utf-8',
  ignoredColumns: [],
  rows,
  rowsLeftOut,
});
const ADMINS = aCheck([
  row('ana@example.org', 'Admin', { displayName: 'Ana Ruiz' }),
  row('ben@example.org', ' AUDITOR '),
  row('cam@example.org', 'Manager'),
  row('dee@example.org', 'Admin', { outcome: 'existing' }),
]);
type Left = ImportSignInCode['people'][number];
const ID = '11111111-1111-4111-8111-111111111101';
const who = (email: string, state: Left['state'], displayName: string | null = null): Left => ({
  id: ID,
  email,
  displayName,
  state,
});
const code = (people: Left[], changes: Partial<ImportSignInCode> = {}): ImportSignInCode => ({
  serverRole: 'lms-admin',
  asked: 0,
  noAccount: 0,
  people,
  more: 0,
  ...changes,
});
const names = () =>
  screen.queryAllByRole('list', { name: C.NAMES_LABEL }).map((list) =>
    within(list)
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  );

beforeEach(() => vi.mocked(saveCsv).mockReset());
afterEach(cleanup);

describe('people whose new role needs a one-time code', () => {
  it('names each of them under what is left to do, said as an alert without the names', () => {
    const left = [
      who('ana@example.org', 'check_device', 'Ana Ruiz'),
      who('eva@example.org', 'check_device'),
      who('ben@example.org', 'unconfirmed'),
    ];
    renderInTheme(<CodeSteps check={ADMINS} signInCode={code(left)} />);
    const [device, unconfirmed] = screen.getAllByRole('alert').map((alert) => alert.textContent);
    expect(device).toContain('These people sign in through a school or company');
    expect(device).toContain('assigns lms-admin to them in Keycloak');
    expect(device).not.toContain('ana@example.org');
    expect(unconfirmed).toContain('did not confirm that it asks this person');
    expect(names()).toEqual([
      ['Ana Ruiz, ana@example.org', 'eva@example.org'],
      ['ben@example.org'],
    ]);
  });

  it('saves the names with what is left, since they are told only once', () => {
    const people = [who('ana@example.org', 'check_device', 'Ana Ruiz')];
    renderInTheme(<CodeSteps check={ADMINS} signInCode={code(people)} />);
    expect(screen.getByText(C.TOLD_ONCE)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: C.GET_STEPS }));
    expect(saveCsv).toHaveBeenCalledWith(C.STEPS_FILE, [
      ['name', 'email', 'what is left to do'],
      ['Ana Ruiz', 'ana@example.org', C.stepCopy('check_device', 'lms-admin', 1)],
    ]);
  });

  it('shows ten names, the rest on request, and counts those the answer left out, once', () => {
    const people = [
      who('first@example.org', 'check_device'),
      ...Array.from({ length: 25 }, (_, at) => who(`p${at}@example.org`, 'unconfirmed')),
    ];
    renderInTheme(<CodeSteps check={ADMINS} signInCode={code(people, { more: 1200 })} />);
    expect(names()[1]).toHaveLength(10);
    expect(screen.getByText('Show 15 more').closest('details')?.open).toBe(false);
    expect(screen.getAllByText(/^1,200 more people have a step left/)).toHaveLength(1);
  });

  it('alerts nobody about those without an account: the invite makes it', () => {
    renderInTheme(<CodeSteps check={ADMINS} signInCode={code([], { noAccount: 3 })} />);
    expect(screen.getByText(C.noAccountCopy(3, 'lms-admin'))).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(names()).toEqual([]);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says nothing when the sign-in server asks all of them', () => {
    const { container } = renderInTheme(
      <CodeSteps check={ADMINS} signInCode={code([], { asked: 2 })} />,
    );
    expect(container.textContent).toBe('');
  });

  it.each([['missing', undefined] as const, ['empty', code([])] as const])(
    'names nobody and claims no step is left when that answer is %s',
    (_, signInCode) => {
      renderInTheme(<CodeSteps check={ADMINS} signInCode={signInCode} />);
      expect(screen.queryByText(/step is left|step may be left/)).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(names()).toEqual([]);
    },
  );

  it('gives a plain note where the LMS does not manage sign-in accounts', () => {
    renderInTheme(<CodeSteps check={ADMINS} />);
    expect(screen.getByText(C.CODE_NOTE)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says nothing for a file that gives neither role', () => {
    const { container } = renderInTheme(
      <CodeSteps check={aCheck([row('cam@example.org', 'Manager')])} found />,
    );
    expect(container.textContent).toBe('');
  });

  it('after a lost answer names those it may be about, only the new ones', () => {
    renderInTheme(<CodeSteps check={ADMINS} found />);
    expect(screen.getByText(C.stepUnknown(false))).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(names()).toEqual([['Ana Ruiz, ana@example.org', 'ben@example.org']]);
  });

  it('after a lost answer to a long file says that there may be more than it names', () => {
    renderInTheme(<CodeSteps check={aCheck([row('ana@example.org', 'Admin')], 900)} found />);
    expect(screen.getByText(C.stepUnknown(true))).toBeTruthy();
    expect(names()).toEqual([['ana@example.org']]);
  });

  it('names nobody of a long file when no line it knows gives either role', () => {
    renderInTheme(<CodeSteps check={aCheck([row('cam@example.org', '')], 900)} found />);
    expect(screen.getByText(C.STEP_UNSEEN)).toBeTruthy();
    expect(names()).toEqual([]);
  });
});
