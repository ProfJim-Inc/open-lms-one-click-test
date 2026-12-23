import type { ImportCheckResponse, ImportResponse } from '@open-lms/contracts';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import * as C from '../../_copy/import';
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

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const aCheck = (added: number, existing: number): ImportCheckResponse => ({
  counts: { new: added, existing, refused: 0 },
  encoding: 'utf-8',
  ignoredColumns: [],
  rows: [],
  rowsLeftOut: added + existing,
});
const BEFORE = aCheck(48, 1);
const SAVED = aCheck(0, 49);
const answers = (check: ImportCheckResponse) => ({ ok: true as const, answer: check });

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const title = () => document.activeElement?.textContent;

/** Imports 48 people of a file that was checked, and leaves it running. */
async function importing(check = BEFORE): Promise<(end: SendEnd<ImportResponse>) => Promise<void>> {
  let end: (value: SendEnd<ImportResponse>) => void = () => undefined;
  vi.mocked(sendCheck).mockResolvedValueOnce(answers(check));
  vi.mocked(sendImport).mockReturnValue(new Promise((resolve) => (end = resolve)));
  const { container } = renderInTheme(<ImportScreen />);
  const file = new File(['email'], 'team.csv', { type: 'text/csv' });
  // jsdom's File cannot give its bytes.
  file.arrayBuffer = () => Promise.resolve(new TextEncoder().encode('email').buffer);
  const picker = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(picker, { target: { files: [file] } });
  await pass(0);
  fireEvent.click(screen.getByRole('button', { name: C.importLabel(check.counts) }));
  return (value) => act(async () => end(value));
}

/** The same, with its answer lost. */
async function lost(code = 'unreachable'): Promise<void> {
  const end = await importing();
  vi.mocked(sendCheck).mockClear();
  await end(refusal(code));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('while people are imported', () => {
  it('says what happens, how long it can take and that nobody has to press again', async () => {
    await importing(aCheck(20_000, 0));
    expect(title()).toBe('Importing 20,000 people');
    const about = screen.getByText(/adding them now, with their teams and roles/).textContent;
    expect(about).toContain('up to a minute');
    expect(about).toContain('Keep this page open and do not start it again');
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it('promises no long wait for a short file', async () => {
    await importing();
    expect(screen.getByText(/a few seconds/)).toBeTruthy();
    expect(screen.queryByText(/a minute/)).toBeNull();
  });

  it('shows how long it has run, and tells a screen reader every half minute', async () => {
    await importing();
    await pass(29 * SECOND);
    expect(screen.getByText('Working for 29 seconds.').getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByText(/Still working/)).toBeNull();
    await pass(41 * SECOND);
    expect(screen.getByText('Working for 1 minute 10 seconds.')).toBeTruthy();
    expect(screen.getByText('Still working after 1 minute.').getAttribute('role')).toBe('status');
  });
});

describe('an import whose answer never comes', () => {
  it.each(['unreachable', 'unexpected'])('looks for itself what was saved (%s)', async (code) => {
    await lost(code);
    expect(title()).toBe(C.FINDING_TITLE);
    expect(screen.queryByText(/was not imported/)).toBeNull();
    vi.mocked(sendCheck).mockResolvedValueOnce(answers(BEFORE)).mockResolvedValue(answers(SAVED));
    await pass(5 * SECOND);
    expect(title()).toBe(C.FINDING_TITLE);
    await pass(10 * SECOND);
    expect(title()).toBe('48 people are here now');
    expect(screen.getByText(C.HERE_ABOUT)).toBeTruthy();
    expect(screen.getByText('1 person was already here.')).toBeTruthy();
    expect(sendImport).toHaveBeenCalledTimes(1);
    expect(sendCheck).toHaveBeenCalledTimes(2);
  });

  it('goes on looking while there is no connection', async () => {
    await lost();
    vi.mocked(sendCheck)
      .mockResolvedValueOnce(refusal('unreachable'))
      .mockResolvedValue(answers(SAVED));
    await pass(15 * SECOND);
    expect(title()).toBe('48 people are here now');
  });

  it('after three minutes says that nobody was added so far, and offers a new check', async () => {
    await lost();
    vi.mocked(sendCheck).mockResolvedValue(answers(BEFORE));
    await pass(4 * MINUTE);
    expect(title()).toBe(C.NOT_SAVED_TITLE);
    expect(screen.getByText(C.NOT_SAVED)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: C.CHECK_AGAIN }));
    await pass(0);
    expect(title()).toBe('team.csv');
    expect(sendImport).toHaveBeenCalledTimes(1);
  });

  it('claims nothing when the LMS stays out of reach', async () => {
    await lost();
    vi.mocked(sendCheck).mockResolvedValue(refusal('unreachable'));
    await pass(4 * MINUTE);
    expect(title()).toBe(C.UNSURE_TITLE);
    expect(screen.getByText(C.UNSURE)).toBeTruthy();
  });

  it('stops at once when the session has ended', async () => {
    await lost();
    vi.mocked(sendCheck).mockResolvedValue(refusal('unauthenticated'));
    await pass(5 * SECOND);
    expect(title()).toBe(C.UNSURE_TITLE);
    expect(screen.getByText(/Your session has ended/)).toBeTruthy();
    await pass(MINUTE);
    expect(sendCheck).toHaveBeenCalledTimes(1);
  });

  it('asks before the page is left while it looks, and no longer once it knows', async () => {
    await lost();
    vi.mocked(sendCheck).mockResolvedValue(answers(SAVED));
    const people = () => screen.getByRole('link', { name: 'People' });
    fireEvent.click(people());
    const question = screen.getByRole('alertdialog', { name: C.LEAVING_UNSURE.title });
    expect(within(question).getByText(C.LEAVING_UNSURE.message)).toBeTruthy();
    fireEvent.click(within(question).getByRole('button', { name: C.LEAVING.confirmLabel }));
    expect(router.push).toHaveBeenCalledWith('/admin/people');
    await pass(5 * SECOND);
    expect(title()).toBe('48 people are here now');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('does not start looking when the page was left before', async () => {
    const end = await importing();
    vi.mocked(sendCheck).mockClear();
    cleanup();
    await end(refusal('unreachable'));
    await pass(MINUTE);
    expect(sendCheck).not.toHaveBeenCalled();
  });

  it('stops looking once the page is left', async () => {
    await lost();
    vi.mocked(sendCheck).mockResolvedValue(answers(BEFORE));
    await pass(5 * SECOND);
    cleanup();
    await pass(MINUTE);
    expect(vi.mocked(sendCheck).mock.calls.length).toBeLessThanOrEqual(2);
  });
});
