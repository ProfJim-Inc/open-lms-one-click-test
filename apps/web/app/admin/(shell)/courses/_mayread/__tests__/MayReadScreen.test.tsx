import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import { changeFieldAction } from '../actions';
import type { ChangeResult } from '../change';
import type { AiItem } from '../load';
import { MayReadScreen } from '../MayReadScreen';

const router = { refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../actions', () => ({ changeFieldAction: vi.fn() }));

const ITEM: AiItem = { id: 'c1', title: 'Giving feedback', kind: 'coach', allowed: ['role'] };
const show = (changes: Partial<AiItem> = {}) =>
  renderInTheme(<MayReadScreen view={{ kind: 'item', item: { ...ITEM, ...changes } }} />);
const toggle = (name: string) => screen.getByRole('switch', { name });
const isOn = (name: string) => toggle(name).getAttribute('aria-checked') === 'true';
const names = () => screen.getAllByRole('switch').map((one) => one.getAttribute('aria-labelledby'));

beforeEach(() => {
  vi.mocked(changeFieldAction).mockReset();
  router.refresh.mockReset();
});
afterEach(cleanup);

describe('what one coach may read', () => {
  it('shows a switch for each thing a launch sends, on only where allowed', () => {
    show();
    expect(names()).toHaveLength(3);
    expect([isOn('Job role'), isOn('Teams'), isOn('Skills to work on')]).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('shows a field from a connected tool only when it is already allowed', async () => {
    show({ allowed: ['deals'] });
    expect(isOn('Deals')).toBe(true);
    expect(names()).toHaveLength(4);
    vi.mocked(changeFieldAction).mockResolvedValue({ kind: 'saved', allowed: [] });
    await userEvent.click(toggle('Deals'));
    expect(isOn('Deals')).toBe(false);
  });

  it('saves a switch as it is used, and shows what is stored now', async () => {
    vi.mocked(changeFieldAction).mockResolvedValue({ kind: 'saved', allowed: ['team'] });
    show();
    await userEvent.click(toggle('Teams'));
    expect(changeFieldAction).toHaveBeenCalledWith({ itemId: 'c1', field: 'team', allow: true });
    expect(screen.getByRole('status').textContent).toBe('Saved.');
    // Someone else had turned the job role off.
    expect([isOn('Job role'), isOn('Teams')]).toEqual([false, true]);
  });

  it('takes one change at a time', async () => {
    let finish = (_result: ChangeResult): void => undefined;
    vi.mocked(changeFieldAction).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    show();
    await userEvent.click(toggle('Teams'));
    expect(screen.getByRole('status').textContent).toBe('Saving.');
    await userEvent.click(toggle('Skills to work on'));
    expect(changeFieldAction).toHaveBeenCalledTimes(1);
    finish({ kind: 'saved', allowed: ['role', 'team'] });
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(isOn('Skills to work on')).toBe(false);
  });
});

describe('a change that was not saved', () => {
  it.each<[ChangeResult, RegExp]>([
    [{ kind: 'failed', requestId: 'req-1' }, /Not saved.*req-1/],
    [{ kind: 'failed', requestId: null }, /Not saved. Try again/],
    [{ kind: 'forbidden' }, /no longer change what is shared/],
    [{ kind: 'signed_out' }, /signed out/],
  ])('puts the switch back and says why: %o', async (result, words) => {
    vi.mocked(changeFieldAction).mockResolvedValue(result);
    show();
    await userEvent.click(toggle('Teams'));
    expect(screen.getByRole('alert').textContent).toMatch(words);
    expect(isOn('Teams')).toBe(false);
    expect(router.refresh).toHaveBeenCalledTimes(result.kind === 'signed_out' ? 1 : 0);
  });

  it('offers to look again when no answer came', async () => {
    vi.mocked(changeFieldAction).mockRejectedValue(new Error('gone'));
    show();
    await userEvent.click(toggle('Teams'));
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('when there is no coach to show', () => {
  it('leads back from an address nothing is at', () => {
    renderInTheme(<MayReadScreen view={{ kind: 'missing' }} />);
    expect(screen.getByRole('link', { name: 'Back to courses' })).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('says why when it could not be read, never that nothing is shared', () => {
    const problem = { kind: 'error', requestId: 'req-1' } as const;
    renderInTheme(<MayReadScreen view={{ kind: 'problem', problem }} />);
    expect(screen.getByText('req-1')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
