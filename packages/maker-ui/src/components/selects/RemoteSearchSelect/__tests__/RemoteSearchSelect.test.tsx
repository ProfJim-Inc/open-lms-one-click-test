import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import type { SelectOption } from '../../shared/option.types';
import { RemoteSearchSelect } from '../RemoteSearchSelect';
import { remoteSearchSelectExamples } from '../RemoteSearchSelect.examples';
import type {
  RemotePage,
  RemotePageRequest,
  RemoteSearchSelectProps,
} from '../RemoteSearchSelect.types';

interface Call {
  request: RemotePageRequest;
  resolve: (page: RemotePage) => void;
  reject: (error: unknown) => void;
}

// A loadPage whose every call waits until the test settles it.
function deferredLoader() {
  const calls: Call[] = [];
  const loadPage = vi.fn(
    (request: RemotePageRequest) =>
      new Promise<RemotePage>((resolve, reject) => calls.push({ request, resolve, reject })),
  );
  const settle = async (index: number, page: RemotePage) => {
    await act(async () => calls[index]?.resolve(page));
  };
  const fail = async (index: number, error: unknown) => {
    await act(async () => calls[index]?.reject(error));
  };
  return { calls, loadPage, settle, fail };
}

const rows = (prefix: string, n: number): SelectOption[] =>
  Array.from({ length: n }, (_, i) => ({
    value: `${prefix}${i + 1}`,
    label: `${prefix} ${i + 1}`,
  }));

const trigger = () => screen.getByRole('button', { name: /^Learner/ });
const search = () => screen.getByRole('combobox', { name: 'Search learners' });

function setup(props: Partial<RemoteSearchSelectProps> = {}) {
  const loader = deferredLoader();
  const onChange = vi.fn();
  renderMaker(
    <RemoteSearchSelect
      label="Learner"
      searchLabel="Search learners"
      loadPage={loader.loadPage}
      pageSize={2}
      debounceMs={0}
      onChange={onChange}
      {...props}
    />,
  );
  return { ...loader, onChange };
}

describe('RemoteSearchSelect', () => {
  it('requests nothing until opened, then loads page 1 behind skeleton rows', async () => {
    const { loadPage, calls, settle } = setup();
    expect(loadPage).not.toHaveBeenCalled();
    await userEvent.click(trigger());
    expect(calls[0]?.request).toMatchObject({ query: '', page: 1, pageSize: 2 });
    expect(screen.getByRole('status')).toHaveTextContent('Loading results');
    expect(document.querySelectorAll('[data-maker-skeleton]').length).toBeGreaterThan(0);
    await settle(0, { options: rows('Ava', 2), hasMore: true, total: 5 });
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(screen.getByRole('navigation', { name: 'Result pages' })).toHaveTextContent(
      'Showing 1–2 of 5',
    );
  });

  it('aborts the stale request when the query changes and renders only the latest', async () => {
    const user = userEvent.setup();
    const { calls, settle } = setup();
    await user.click(trigger());
    await user.keyboard('ab');
    await user.keyboard('c');
    const latest = calls.at(-1);
    expect(latest?.request.query).toBe('abc');
    const stale = calls.find((c) => c.request.query === 'ab');
    expect(stale?.request.signal.aborted).toBe(true);
    await settle(calls.length - 1, { options: rows('abc', 1), hasMore: false });
    await settle(calls.indexOf(stale as Call), { options: rows('ab', 2), hasMore: false });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['abc 1']);
  });

  it('debounces typing into one request', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { calls } = setup({ debounceMs: 250 });
    await user.click(trigger());
    await user.keyboard('jo');
    expect(calls.map((c) => c.request.query)).toEqual(['']);
    await act(async () => void vi.advanceTimersByTime(300));
    expect(calls.map((c) => c.request.query)).toEqual(['', 'jo']);
    vi.useRealTimers();
  });

  it('pages with the footer pager and shows end of list without a total', async () => {
    const user = userEvent.setup();
    const { calls, settle } = setup();
    await user.click(trigger());
    await settle(0, { options: rows('Ava', 2), hasMore: true });
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(calls[1]?.request).toMatchObject({ page: 2 });
    await settle(1, { options: rows('Ben', 1), hasMore: false });
    const pager = screen.getByRole('navigation', { name: 'Result pages' });
    expect(pager).toHaveTextContent('End of list');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('a new query starts again at page 1', async () => {
    const user = userEvent.setup();
    const { calls, settle } = setup();
    await user.click(trigger());
    await settle(0, { options: rows('Ava', 2), hasMore: true });
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await user.click(search());
    await user.keyboard('b');
    expect(calls.at(-1)?.request).toMatchObject({ query: 'b', page: 1 });
  });

  it('shows no matches for an empty page', async () => {
    const { settle } = setup();
    await userEvent.click(trigger());
    await settle(0, { options: [], hasMore: false, total: 0 });
    expect(screen.getByRole('status')).toHaveTextContent('No matches');
  });

  it('shows an error with Retry that runs the request again', async () => {
    const user = userEvent.setup();
    const { calls, fail, settle } = setup({ errorText: () => 'Server is down' });
    await user.click(trigger());
    await fail(0, new Error('500'));
    expect(screen.getByRole('alert')).toHaveTextContent('Server is down');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(calls).toHaveLength(2);
    await settle(1, { options: rows('Ava', 1), hasMore: false });
    expect(screen.getByRole('option', { name: 'Ava 1' })).toBeInTheDocument();
  });

  it('ignores a failure from an aborted request', async () => {
    const user = userEvent.setup();
    const { calls, fail } = setup();
    await user.click(trigger());
    await user.keyboard('x');
    await fail(0, new DOMException('Aborted', 'AbortError'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(calls).toHaveLength(2);
  });

  it('chooses with the keyboard and keeps the label once the page is gone', async () => {
    const user = userEvent.setup();
    const { settle, onChange } = setup();
    trigger().focus();
    await user.keyboard('{ArrowDown}');
    await settle(0, { options: rows('Ava', 2), hasMore: false });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('Ava2', { value: 'Ava2', label: 'Ava 2' });
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveAccessibleName('Learner Ava 2');
  });

  it('shows valueLabel for a value that is not in the results', () => {
    setup({ defaultValue: 'l-77', valueLabel: 'Jonah Hughes' });
    expect(trigger()).toHaveTextContent('Jonah Hughes');
  });

  it('puts the prefix before what is chosen', () => {
    setup({ defaultValue: 'l-77', valueLabel: 'Jonah Hughes', prefix: 'Made by' });
    expect(trigger()).toHaveTextContent('Made by: Jonah Hughes');
  });

  it('aborts the in-flight request when closed', async () => {
    const user = userEvent.setup();
    const { calls } = setup();
    await user.click(trigger());
    await user.keyboard('{Escape}');
    expect(calls[0]?.request.signal.aborted).toBe(true);
    expect(trigger()).toHaveFocus();
  });

  it('has no serious axe violations open with results', async () => {
    const { settle } = setup();
    await userEvent.click(trigger());
    await settle(0, { options: rows('Ava', 2), hasMore: true, total: 4 });
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2));
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(remoteSearchSelectExamples)).toEqual([]);
  });
});

describe('RemoteSearchSelect review hardening', () => {
  it('4715454651: Next follows hasMore even when a total is known', async () => {
    const { settle } = setup();
    await userEvent.click(trigger());
    await settle(0, { options: rows('Ava', 2), hasMore: false, total: 100 });
    const pager = screen.getByRole('navigation', { name: 'Result pages' });
    expect(pager).toHaveTextContent('Showing 1–2 of 100');
    expect(pager).toHaveTextContent('Page 1 of 50');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('4715454667: never calls errorText before a request fails', async () => {
    const errorText = vi.fn((error: unknown) => (error as Error).message);
    const { fail } = setup({ errorText });
    expect(errorText).not.toHaveBeenCalled();
    await userEvent.click(trigger());
    expect(errorText).not.toHaveBeenCalled();
    await fail(0, new Error('Gateway timeout'));
    expect(screen.getByRole('alert')).toHaveTextContent('Gateway timeout');
    expect(errorText.mock.calls.every(([error]) => error instanceof Error)).toBe(true);
  });

  it('4715454669: a loader that throws synchronously shows the error and can retry', async () => {
    let calls = 0;
    const loadPage = (): Promise<RemotePage> => {
      calls += 1;
      if (calls === 1) {
        throw new Error('bad config');
      }
      return Promise.resolve({ options: rows('Ava', 1), hasMore: false });
    };
    const user = userEvent.setup();
    renderMaker(
      <RemoteSearchSelect
        label="Learner"
        searchLabel="Search learners"
        loadPage={loadPage}
        debounceMs={0}
      />,
    );
    await user.click(trigger());
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load results.");
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('option', { name: 'Ava 1' })).toBeInTheDocument();
  });

  it('4715454671: going back to an earlier query starts at page 1 again', async () => {
    const user = userEvent.setup();
    const { calls, settle } = setup();
    await user.click(trigger());
    await user.keyboard('a');
    await settle(calls.length - 1, { options: rows('a', 2), hasMore: true });
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(calls.at(-1)?.request).toMatchObject({ query: 'a', page: 2 });
    await user.click(search());
    await user.keyboard('{Backspace}b');
    expect(calls.at(-1)?.request).toMatchObject({ query: 'b', page: 1 });
    await user.keyboard('{Backspace}a');
    expect(calls.at(-1)?.request).toMatchObject({ query: 'a', page: 1 });
  });

  it('4715454680: a highlight set on the old results never outlives a shorter new list', async () => {
    const user = userEvent.setup();
    const { calls, settle } = setup({ debounceMs: 40 });
    await user.click(trigger());
    await settle(0, { options: rows('Ava', 3), hasMore: false });
    await user.keyboard('x');
    fireEvent.mouseMove(screen.getByRole('option', { name: 'Ava 3' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    await settle(1, { options: rows('x', 1), hasMore: false });
    const id = search().getAttribute('aria-activedescendant');
    expect(id).not.toBeNull();
    expect(document.getElementById(id ?? '')).toHaveTextContent('x 1');
  });

  it('4715454712: Escape from Retry or the pager closes the panel once and refocuses the trigger', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { fail } = setup({ onOpenChange });
    await user.click(trigger());
    await fail(0, new Error('500'));
    screen.getByRole('button', { name: 'Retry' }).focus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(trigger()).toHaveFocus();
    await user.click(trigger());
    await user.keyboard('{Escape}');
    expect(onOpenChange.mock.calls).toEqual([[true], [false], [true], [false]]);
  });
});

describe('RemoteSearchSelect footer text', () => {
  it('4715636767: describes the loaded page when a known total does not cover it', async () => {
    const user = userEvent.setup();
    const { settle } = setup();
    await user.click(trigger());
    await settle(0, { options: rows('Ava', 2), hasMore: true, total: 4 });
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await settle(1, { options: rows('Ben', 2), hasMore: true, total: 2 });
    const pager = screen.getByRole('navigation', { name: 'Result pages' });
    expect(pager).toHaveTextContent(/Page 2$/);
    expect(pager).not.toHaveTextContent('Page 1 of 1');
    expect(pager).not.toHaveTextContent('Showing 1–2 of 2');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
  });

  it('4715636767: keeps the known-total text while the total covers the page', async () => {
    const user = userEvent.setup();
    const { settle } = setup();
    await user.click(trigger());
    await settle(0, { options: rows('Ava', 2), hasMore: true, total: 4 });
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await settle(1, { options: rows('Ben', 2), hasMore: false, total: 4 });
    const pager = screen.getByRole('navigation', { name: 'Result pages' });
    expect(pager).toHaveTextContent('Showing 3–4 of 4');
    expect(pager).toHaveTextContent('Page 2 of 2');
  });
});
