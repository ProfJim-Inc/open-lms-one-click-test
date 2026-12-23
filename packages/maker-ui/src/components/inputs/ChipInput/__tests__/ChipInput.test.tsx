import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { ChipInput } from '../ChipInput';
import { chipInputExamples } from '../ChipInput.examples';

const domain = (text: string): string | null =>
  /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(text) ? null : `"${text}" is not a domain.`;

const chips = (): string[] =>
  screen.queryAllByRole('listitem').map((item) => item.textContent ?? '');

function Controlled(): JSX.Element {
  const [value, setValue] = useState(['riverside.example']);
  return <ChipInput label="Domains" value={value} onChange={setValue} />;
}

describe('ChipInput', () => {
  it('labels its text input and lists chips', () => {
    renderMaker(<ChipInput label="Domains" defaultValue={['a.edu', 'b.edu']} />);
    expect(screen.getByRole('textbox', { name: 'Domains' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Domains' })).toBeInTheDocument();
    expect(chips()).toEqual(['a.edu', 'b.edu']);
  });

  it('adds a chip on Enter and on comma, trimming and clearing the input', async () => {
    const onChange = vi.fn();
    renderMaker(<ChipInput label="Domains" onChange={onChange} />);
    const input = screen.getByRole('textbox');
    await userEvent.type(input, '  a.edu {Enter}b.edu,');
    expect(chips()).toEqual(['a.edu', 'b.edu']);
    expect(input).toHaveValue('');
    expect(onChange).toHaveBeenLastCalledWith(['a.edu', 'b.edu']);
  });

  it('splits a pasted list', async () => {
    renderMaker(<ChipInput label="Domains" />);
    await userEvent.click(screen.getByRole('textbox'));
    await userEvent.paste('a.edu, b.edu,c.edu');
    expect(chips()).toEqual(['a.edu', 'b.edu', 'c.edu']);
  });

  it('shows an inline error from validate and keeps the text', async () => {
    renderMaker(<ChipInput label="Domains" validate={domain} />);
    const input = screen.getByRole('textbox');
    await userEvent.type(input, 'nope{Enter}');
    expect(chips()).toEqual([]);
    expect(input).toHaveValue('nope');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('"nope" is not a domain.');
    await userEvent.type(input, '.edu');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('refuses duplicates with an inline message', async () => {
    renderMaker(<ChipInput label="Domains" defaultValue={['a.edu']} />);
    const input = screen.getByRole('textbox');
    await userEvent.type(input, 'a.edu{Enter}');
    expect(chips()).toEqual(['a.edu']);
    expect(input).toHaveAccessibleDescription('"a.edu" is already added.');
  });

  it('removes a chip with its labelled remove button', async () => {
    const onChange = vi.fn();
    renderMaker(
      <ChipInput label="Domains" defaultValue={['a.edu', 'b.edu']} onChange={onChange} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remove a.edu' }));
    expect(chips()).toEqual(['b.edu']);
    expect(onChange).toHaveBeenCalledWith(['b.edu']);
    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('removes the last chip with Backspace on an empty input', async () => {
    renderMaker(<Controlled />);
    await userEvent.click(screen.getByRole('textbox'));
    await userEvent.keyboard('{Backspace}');
    expect(chips()).toEqual([]);
  });

  it('shows an outside error and a hint', () => {
    renderMaker(<ChipInput label="Domains" hint="Press Enter to add" error="Add at least one" />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Add at least one Press Enter to add');
  });

  it('drops the remove buttons and locks the input when disabled', () => {
    renderMaker(<ChipInput label="Domains" defaultValue={['a.edu']} disabled />);
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(chips()).toEqual(['a.edu']);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows chips without remove buttons and ignores keys when read-only', async () => {
    const onChange = vi.fn();
    renderMaker(
      <ChipInput label="Domains" defaultValue={['a.edu']} readOnly onChange={onChange} />,
    );
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('readonly');
    expect(screen.queryByRole('button')).toBeNull();
    await userEvent.click(input);
    await userEvent.keyboard('{Backspace}b.edu{Enter}');
    expect(chips()).toEqual(['a.edu']);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps the input on the chip row until the row is full', () => {
    renderMaker(<ChipInput label="Domains" defaultValue={['a.edu', 'b.edu']} />);
    expect(screen.getByRole('textbox')).toHaveStyle({ flex: '1 1 120px', minWidth: '120px' });
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(chipInputExamples)).toEqual([]);
  });
});

describe('ChipInput composition and multi-line paste', () => {
  it('does not add a chip when Enter confirms an IME candidate', async () => {
    renderMaker(<ChipInput label="Domains" />);
    const input = screen.getByRole('textbox');
    await userEvent.type(input, 'riverside.example');
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(chips()).toEqual([]);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(chips()).toEqual(['riverside.example']);
  });

  it('splits a newline-separated paste into chips', () => {
    renderMaker(<ChipInput label="Domains" />);
    const input = screen.getByRole('textbox');
    fireEvent.paste(input, { clipboardData: { getData: () => 'a.edu\r\nb.edu\nc.edu' } });
    expect(chips()).toEqual(['a.edu', 'b.edu', 'c.edu']);
    expect(input).toHaveValue('');
  });

  it('inserts a multi-line paste at the caret of the draft', async () => {
    renderMaker(<ChipInput label="Domains" />);
    const input = screen.getByRole<HTMLInputElement>('textbox');
    await userEvent.type(input, 'x.edu');
    input.setSelectionRange(0, 0);
    fireEvent.paste(input, { clipboardData: { getData: () => 'a.edu\n' } });
    expect(chips()).toEqual(['a.edu', 'x.edu']);
  });
});

describe('ChipInput duplicate message', () => {
  it('clears the duplicate message once the clashing chip is removed', async () => {
    renderMaker(<ChipInput label="Domains" defaultValue={['a.edu']} />);
    const input = screen.getByRole('textbox');
    await userEvent.type(input, 'a.edu{Enter}');
    expect(screen.getByText('"a.edu" is already added.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove a.edu' }));
    expect(screen.queryByText('"a.edu" is already added.')).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute('aria-invalid');
  });
});
