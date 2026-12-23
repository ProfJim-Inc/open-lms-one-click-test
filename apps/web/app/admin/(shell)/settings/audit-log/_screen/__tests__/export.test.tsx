import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anAuditEvent } from '../../../../../../../test/audit';
import { renderInTheme } from '../../../../../../../test/render';
import { NO_FILTERS, type AuditState } from '../../_state/address';
import type { AuditView } from '../../_state/load';
import { AuditScreen } from '../AuditScreen';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../../../people/_pick/actions', () => ({ findPeopleAction: vi.fn() }));

const viewOf = (changes: Partial<AuditState> = {}, records = [anAuditEvent()]): AuditView => ({
  kind: 'records',
  state: { ...NO_FILTERS, ...changes },
  names: { who: null, about: null },
  records,
  units: {},
  next: null,
  recovered: false,
});
const send = vi.fn<typeof fetch>();
const saved: string[] = [];
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Export CSV' });

beforeEach(() => {
  send.mockReset();
  saved.length = 0;
  vi.stubGlobal('fetch', send);
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push(this.download);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Export CSV', () => {
  it('saves what the filters leave, whatever page is open', async () => {
    send.mockResolvedValue(new Response('a'));
    renderInTheme(<AuditScreen view={viewOf({ group: 'roles', after: 'c1' })} />);
    await userEvent.click(button());
    await waitFor(() => expect(saved).toEqual([expect.stringMatching(/^audit-log-[\d-]+\.csv$/)]));
    expect(send.mock.calls).toEqual([['/admin/settings/audit-log/export?group=roles']]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    [400, /more than 10,000 records, or the search takes too long/],
    [403, /can no longer export/],
    [502, /could not be made just now/],
  ])('says why there is no file after a %i, until the filters change', async (status, words) => {
    send.mockResolvedValue(new Response(null, { status }));
    const { rerender } = renderInTheme(<AuditScreen view={viewOf()} />);
    await userEvent.click(button());
    expect((await screen.findByRole('alert')).textContent).toMatch(words);
    expect(saved).toEqual([]);
    rerender(<AuditScreen view={viewOf({ group: 'roles' })} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('has nothing to save from an empty log, or one that could not be read', () => {
    const { rerender } = renderInTheme(<AuditScreen view={viewOf({}, [])} />);
    expect(button().disabled).toBe(true);
    const { state, names } = viewOf();
    rerender(
      <AuditScreen view={{ kind: 'problem', state, names, problem: { kind: 'too_broad' } }} />,
    );
    expect(button().disabled).toBe(true);
  });
});
