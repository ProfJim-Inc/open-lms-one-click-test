import type { ImportCheckResponse, ImportRow } from '@open-lms/contracts';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import * as C from '../../_copy/import';
import { saveCsv } from '../csv-file';
import { ImportScreen } from '../ImportScreen';
import { refusal, sendCheck, sendImport, type SendEnd } from '../send';

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/admin/people/import',
}));
vi.mock('../send', async (original) => ({
  ...(await original<object>()),
  sendCheck: vi.fn(),
  sendImport: vi.fn(),
}));
vi.mock('../csv-file', async (original) => ({
  ...(await original<object>()),
  saveCsv: vi.fn(),
}));

const row = (line: number, changes: Partial<ImportRow> = {}): ImportRow => ({
  line,
  email: `person${line}@example.org`,
  displayName: `Person ${line}`,
  team: '',
  role: '',
  outcome: 'new',
  ...changes,
});
const BAD = row(4, { email: 'no at sign', outcome: 'refused', reason: 'invalid_email' });
const HERE = row(3, { outcome: 'existing' });

function aCheck(changes: Partial<ImportCheckResponse> = {}): ImportCheckResponse {
  const rows = changes.rows ?? [BAD, row(2), HERE];
  const count = (outcome: ImportRow['outcome']) =>
    rows.filter((each) => each.outcome === outcome).length;
  return {
    counts: { new: count('new'), existing: count('existing'), refused: count('refused') },
    encoding: 'utf-8',
    ignoredColumns: [],
    rows,
    rowsLeftOut: 0,
    ...changes,
  };
}

const show = () => renderInTheme(<ImportScreen />).container;
function choose(container: HTMLElement, text = 'email\na@example.org', name = 'team.csv'): void {
  const file = new File([text], name, { type: name.endsWith('.csv') ? 'text/csv' : '' });
  // jsdom's File cannot give its bytes.
  file.arrayBuffer = () => Promise.resolve(new TextEncoder().encode(text).buffer);
  const picker = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(picker, { target: { files: [file] } });
}
const heading = (name: string) => screen.findByRole('heading', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const list = (name: string) => within(screen.getByRole('list', { name }));

/** Opens the page and brings it to what the check said. */
async function checked(check = aCheck()): Promise<HTMLElement> {
  vi.mocked(sendCheck).mockResolvedValue({ ok: true, answer: check });
  const container = show();
  choose(container);
  await heading('team.csv');
  return container;
}

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

describe('choosing a file', () => {
  it('says what the file needs and gives an example to start from', () => {
    show();
    const terms = screen.getAllByRole('term').map((term) => term.textContent);
    expect(terms).toEqual(['email', 'name', 'team', 'role']);
    fireEvent.click(button(C.GET_EXAMPLE));
    expect(saveCsv).toHaveBeenCalledWith(C.EXAMPLE_FILE, C.EXAMPLE_ROWS);
  });

  it('says that nobody is added while the file is checked', async () => {
    vi.mocked(sendCheck).mockReturnValue(new Promise(() => undefined));
    choose(show());
    const title = await heading(C.checkingFile('team.csv'));
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(screen.getByText(C.CHECKING_ABOUT)).toBeTruthy();
  });

  it('refuses an empty file without asking the server', async () => {
    choose(show(), '');
    const title = await heading(C.refusedFile('team.csv'));
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(screen.getByText(/It has no people in it/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: C.CHECK_AGAIN })).toBeNull();
    expect(sendCheck).not.toHaveBeenCalled();
  });

  it('refuses a file that is not a CSV where it was chosen', () => {
    choose(show(), 'x', 'people.xlsx');
    expect(screen.getByText(C.NOT_CSV)).toBeTruthy();
    expect(sendCheck).not.toHaveBeenCalled();
  });

  it.each([
    ['file.columns', /one of them has to be email/],
    ['file.encoding', /not a text file/],
    ['file.quotes', /never closed/],
    ['file.lines', /more than 20,000 people/],
  ])('says in plain words why a file cannot be read (%s)', async (problem, words) => {
    vi.mocked(sendCheck).mockResolvedValue(refusal('validation_failed', [problem]));
    choose(show());
    expect(await screen.findByText(words)).toBeTruthy();
  });

  it('checks the same file again after a lost connection, without choosing it', async () => {
    vi.mocked(sendCheck).mockResolvedValueOnce(refusal('unreachable'));
    choose(show());
    expect(await screen.findByText(/could not be reached/)).toBeTruthy();
    vi.mocked(sendCheck).mockResolvedValueOnce({ ok: true, answer: aCheck() });
    fireEvent.click(button(C.CHECK_AGAIN));
    expect(await heading('team.csv')).toBeTruthy();
  });

  it('takes no second file while one is checked', async () => {
    vi.mocked(sendCheck).mockReturnValue(new Promise(() => undefined));
    const container = show();
    choose(container);
    await heading(C.checkingFile('team.csv'));
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });
});

describe('what the check found', () => {
  it('counts the new, those already here and the lines that cannot be used', async () => {
    await checked();
    const counts = list(C.COUNTS_LABEL).getAllByRole('listitem');
    expect(counts.map((item) => item.textContent)).toEqual([
      '1 new',
      '1 already here',
      "1 can't be used",
    ]);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('team.csv'));
  });

  it('gives every line that cannot be used with its number and the reason', async () => {
    await checked();
    const [line] = list(C.REFUSED_TITLE).getAllByRole('listitem');
    expect(line?.textContent).toContain('Line 4');
    expect(line?.textContent).toContain('no at sign');
    expect(line?.textContent).toContain(C.REASONS.invalid_email);
    fireEvent.click(button(C.GET_REFUSED));
    expect(vi.mocked(saveCsv).mock.calls[0]?.[0]).toBe(C.LEFT_OUT_FILE);
    expect(vi.mocked(saveCsv).mock.calls[0]?.[1]).toHaveLength(2);
    expect(screen.queryByText(C.MARKED)).toBeNull();
  });

  it('says what to take out of the download when a cell in it could run as a formula', async () => {
    await checked(aCheck({ rows: [{ ...BAD, email: '@anna' }, row(2)] }));
    expect(screen.getByText(C.MARKED)).toBeTruthy();
  });

  it('says that no emails are sent and that new people need a sign-in account', async () => {
    await checked();
    expect(screen.getByText(C.NO_EMAILS_SENT)).toBeTruthy();
  });

  it('names the columns that are not used, and asks to look at guessed letters', async () => {
    await checked(aCheck({ encoding: 'windows-1252', ignoredColumns: ['phone', 'city'] }));
    expect(screen.getByText('These columns are not used: phone, city.')).toBeTruthy();
    expect(screen.getByText(C.GUESSED_LETTERS)).toBeTruthy();
  });

  it('offers no import when nobody is new', async () => {
    await checked(aCheck({ rows: [HERE] }));
    expect(screen.queryByRole('button', { name: /^Import/ })).toBeNull();
    expect(screen.getByText(C.NOBODY_NEW)).toBeTruthy();
    fireEvent.click(button(C.CHOOSE_ANOTHER));
    expect(screen.getByRole('group', { name: C.FILE_LABEL })).toBeTruthy();
  });

  it('says what an empty role means for who is added, and for nobody else', async () => {
    await checked(aCheck({ rows: [row(2, { team: 'Support' }), HERE] }));
    expect(list(C.NEW_TITLE).getByText('Learner · Support')).toBeTruthy();
    expect(list(C.EXISTING_TITLE).queryByText(/Learner/)).toBeNull();
  });

  it('shows ten lines, then more with focus on the first of them, and counts the rest', async () => {
    const rows = Array.from({ length: 25 }, (_, at) => row(at + 2));
    await checked(
      aCheck({ rows, rowsLeftOut: 1000, counts: { new: 1025, existing: 0, refused: 0 } }),
    );
    expect(list(C.NEW_TITLE).getAllByRole('listitem')).toHaveLength(10);
    fireEvent.click(button('Show 15 more'));
    expect(list(C.NEW_TITLE).getAllByRole('listitem')).toHaveLength(25);
    expect(document.activeElement?.textContent).toContain('Line 12');
    expect(screen.getByText('1,000 more in the file, not shown.')).toBeTruthy();
  });
});

describe('importing', () => {
  const IMPORT = 'Import 1 person, leave out 1 line';
  const counts = { added: 1, existing: 1, skipped: 1 };

  it('sends the very file that was checked, once, however often it is clicked', async () => {
    let end: (value: SendEnd<typeof counts>) => void = () => undefined;
    await checked();
    vi.mocked(sendImport).mockReturnValue(new Promise((resolve) => (end = resolve)));
    const go = button(IMPORT);
    fireEvent.click(go);
    fireEvent.click(go);
    expect(document.activeElement?.textContent).toBe('Importing 1 person');
    expect(sendImport).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendImport).mock.calls[0]?.[0]).toBe(vi.mocked(sendCheck).mock.calls[0]?.[0]);
    await act(async () => end({ ok: true, answer: counts }));
    expect(document.activeElement?.textContent).toBe('1 person added');
    expect(screen.getByText('1 person was already here. 1 line was left out.')).toBeTruthy();
    expect(screen.queryByText(C.CHANGED_MEANWHILE)).toBeNull();
    expect(screen.getByText(C.INVITE_NEXT)).toBeTruthy();
    expect(button('Download the line left out')).toBeTruthy();
    expect(router.refresh).toHaveBeenCalledTimes(1);
    fireEvent.click(button(C.SEE_PEOPLE));
    expect(router.push).toHaveBeenCalledWith('/admin/people');
  });

  it('names no left-out lines when there are none', async () => {
    await checked(aCheck({ rows: [row(2), row(3)] }));
    expect(button('Import 2 people')).toBeTruthy();
  });

  it('says so when the numbers differ from the check', async () => {
    await checked();
    vi.mocked(sendImport).mockResolvedValue({
      ok: true,
      answer: { added: 0, existing: 2, skipped: 1 },
    });
    fireEvent.click(button(IMPORT));
    expect(await heading('Nobody was added')).toBeTruthy();
    expect(screen.getByText(C.CHANGED_MEANWHILE)).toBeTruthy();
    expect(screen.queryByText(C.INVITE_NEXT)).toBeNull();
  });

  it('asks before the page is left while it runs', async () => {
    await checked();
    vi.mocked(sendImport).mockReturnValue(new Promise(() => undefined));
    fireEvent.click(button(IMPORT));
    fireEvent.click(screen.getByRole('link', { name: 'People' }));
    const question = await screen.findByRole('alertdialog', { name: C.LEAVING.title });
    fireEvent.click(within(question).getByRole('button', { name: C.LEAVING.confirmLabel }));
    expect(router.push).toHaveBeenCalledWith('/admin/people');
  });

  it('says that nobody was added when someone else is changing people', async () => {
    await checked();
    vi.mocked(sendImport).mockResolvedValue(refusal('conflict'));
    fireEvent.click(button(IMPORT));
    expect(await screen.findByText(/Nobody was added this time/)).toBeTruthy();
  });
});
