import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { SearchField } from '../SearchField';
import { searchFieldExamples } from '../SearchField.examples';

function Controlled({ initial = '' }: { initial?: string }): JSX.Element {
  const [value, setValue] = useState(initial);
  return <SearchField aria-label="Search people" value={value} onChange={setValue} />;
}

afterEach(() => vi.useRealTimers());

describe('SearchField', () => {
  it('is a searchbox with a search icon', () => {
    renderMaker(<SearchField aria-label="Search people" />);
    const box = screen.getByRole('searchbox', { name: 'Search people' });
    expect(box.parentElement?.querySelector('[data-icon="search"]')).not.toBeNull();
  });

  it('shows the clear button only when non-empty', async () => {
    renderMaker(<SearchField aria-label="Search people" />);
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    await userEvent.type(screen.getByRole('searchbox'), 'ana');
    expect(screen.getByRole('button', { name: 'Clear search' })).toBeInTheDocument();
  });

  it('clears on the clear button and returns focus to the input', async () => {
    const onChange = vi.fn();
    const onClear = vi.fn();
    renderMaker(
      <SearchField aria-label="Search" defaultValue="ana" onChange={onChange} onClear={onClear} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    const box = screen.getByRole('searchbox');
    expect(box).toHaveValue('');
    expect(box).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  });

  it('clears on Escape', async () => {
    renderMaker(<Controlled initial="lee" />);
    const box = screen.getByRole('searchbox');
    box.focus();
    await userEvent.keyboard('{Escape}');
    expect(box).toHaveValue('');
  });

  it('calls onSearch with the value on Enter', async () => {
    const onSearch = vi.fn();
    renderMaker(<SearchField aria-label="Search" onSearch={onSearch} />);
    await userEvent.type(screen.getByRole('searchbox'), 'math{Enter}');
    expect(onSearch).toHaveBeenCalledWith('math');
  });

  it('keeps caret and selection when a controlled parent re-renders', () => {
    const { rerender } = renderMaker(
      <SearchField aria-label="Search" value="hello world" onChange={vi.fn()} />,
    );
    const box = screen.getByRole<HTMLInputElement>('searchbox');
    box.focus();
    box.setSelectionRange(2, 5);
    rerender(<SearchField aria-label="Search" value="hello world" onChange={vi.fn()} />);
    expect(box.selectionStart).toBe(2);
    expect(box.selectionEnd).toBe(5);
  });

  it('keeps the caret where the user typed mid-value', async () => {
    renderMaker(<Controlled initial="helo" />);
    const box = screen.getByRole<HTMLInputElement>('searchbox');
    await userEvent.type(box, 'l', { initialSelectionStart: 3, initialSelectionEnd: 3 });
    expect(box).toHaveValue('hello');
    expect(box.selectionStart).toBe(4);
  });

  it('debounces onChange while the input shows every keystroke', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onChange = vi.fn();
    renderMaker(<SearchField aria-label="Search" debounceMs={300} onChange={onChange} />);
    await user.type(screen.getByRole('searchbox'), 'abc');
    expect(screen.getByRole('searchbox')).toHaveValue('abc');
    expect(onChange).not.toHaveBeenCalledWith('abc');
    act(() => vi.advanceTimersByTime(300));
    expect(onChange).toHaveBeenLastCalledWith('abc');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('follows a new controlled value from the parent', () => {
    const { rerender } = renderMaker(
      <SearchField aria-label="Search" value="a" onChange={vi.fn()} />,
    );
    rerender(<SearchField aria-label="Search" value="reset" onChange={vi.fn()} />);
    expect(screen.getByRole('searchbox')).toHaveValue('reset');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(searchFieldExamples)).toEqual([]);
  });
});
