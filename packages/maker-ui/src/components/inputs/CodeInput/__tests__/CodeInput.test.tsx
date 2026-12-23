import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { CodeInput } from '../CodeInput';
import { codeInputExamples } from '../CodeInput.examples';
import { insertedText } from '../useCodeBoxes';

const boxes = (): HTMLInputElement[] => screen.getAllByRole<HTMLInputElement>('textbox');
const box = (i: number): HTMLInputElement => boxes()[i] as HTMLInputElement;
const code = (): string =>
  boxes()
    .map((b) => b.value)
    .join('');

function Controlled(): JSX.Element {
  const [value, setValue] = useState('');
  return (
    <>
      <CodeInput label="Sign-in code" value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe('CodeInput', () => {
  it('renders six boxes in a labelled group by default', () => {
    renderMaker(<CodeInput label="Sign-in code" />);
    expect(screen.getByRole('group', { name: 'Sign-in code' })).toBeInTheDocument();
    expect(boxes()).toHaveLength(6);
    expect(box(0)).toHaveAccessibleName('Digit 1 of 6');
  });

  it('renders N boxes', () => {
    renderMaker(<CodeInput label="PIN" length={4} />);
    expect(boxes()).toHaveLength(4);
  });

  it('marks only the first box as the one-time-code target', () => {
    renderMaker(<CodeInput label="Code" />);
    expect(box(0)).toHaveAttribute('autocomplete', 'one-time-code');
    expect(box(1)).toHaveAttribute('autocomplete', 'off');
    expect(box(0)).toHaveAttribute('inputmode', 'numeric');
  });

  it('advances as the user types and ignores characters outside the pattern', async () => {
    renderMaker(<CodeInput label="Code" />);
    await userEvent.click(box(0));
    await userEvent.keyboard('1a2');
    expect(code()).toBe('12');
    expect(box(2)).toHaveFocus();
  });

  it('fills every box from a paste and completes', async () => {
    const onComplete = vi.fn();
    renderMaker(<CodeInput label="Code" onComplete={onComplete} />);
    await userEvent.click(box(0));
    await userEvent.paste('12 34-56');
    expect(code()).toBe('123456');
    expect(onComplete).toHaveBeenCalledWith('123456');
    expect(box(5)).toHaveFocus();
  });

  it('calls onComplete once the last box is typed', async () => {
    const onComplete = vi.fn();
    renderMaker(<CodeInput label="Code" length={4} onComplete={onComplete} />);
    await userEvent.click(box(0));
    await userEvent.keyboard('987');
    expect(onComplete).not.toHaveBeenCalled();
    await userEvent.keyboard('6');
    expect(onComplete).toHaveBeenCalledWith('9876');
  });

  it('clears backwards with Backspace', async () => {
    renderMaker(<CodeInput label="Code" defaultValue="123" />);
    await userEvent.click(box(3));
    await userEvent.keyboard('{Backspace}');
    expect(code()).toBe('12');
    expect(box(2)).toHaveFocus();
    await userEvent.keyboard('{Backspace}');
    expect(code()).toBe('1');
  });

  it('moves with the arrow, Home and End keys', async () => {
    renderMaker(<CodeInput label="Code" defaultValue="123456" />);
    await userEvent.click(box(2));
    await userEvent.keyboard('{ArrowLeft}');
    expect(box(1)).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(box(3)).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(box(0)).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(box(5)).toHaveFocus();
  });

  it('replaces a filled box when typed over', async () => {
    renderMaker(<CodeInput label="Code" defaultValue="111111" />);
    await userEvent.click(box(1));
    await userEvent.keyboard('9');
    expect(code()).toBe('191111');
  });

  it('reports a controlled value', async () => {
    renderMaker(<Controlled />);
    await userEvent.click(box(0));
    await userEvent.keyboard('42');
    expect(screen.getByTestId('value')).toHaveTextContent('42');
  });

  it('shows an error on every box', () => {
    renderMaker(<CodeInput label="Code" error="That code has expired." />);
    for (const box of boxes()) {
      expect(box).toHaveAttribute('aria-invalid', 'true');
      expect(box).toHaveAccessibleDescription('That code has expired.');
    }
  });

  it('locks every box', () => {
    renderMaker(<CodeInput label="Code" defaultValue="123456" locked />);
    for (const box of boxes()) {
      expect(box).toBeDisabled();
    }
    expect(screen.getByRole('group')).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows a spinner over the locked boxes while busy, and announces the busy label', () => {
    renderMaker(
      <CodeInput label="Code" defaultValue="123456" busy busyLabel="Checking your code" />,
    );
    for (const box of boxes()) {
      expect(box).toBeDisabled();
      // keeps the rest look, as a loading Button does, instead of the disabled fill
      expect(box).not.toHaveAttribute('data-disabled');
      expect(box).toHaveAttribute('data-busy');
    }
    expect(screen.getByRole('group')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Checking your code');
  });

  it('marks the empty boxes, where the short caret is drawn', () => {
    renderMaker(<CodeInput label="Code" defaultValue="12" />);
    expect(box(1)).not.toHaveAttribute('data-empty');
    expect(box(2)).toHaveAttribute('data-empty');
  });

  it('shows no spinner when not busy', () => {
    renderMaker(<CodeInput label="Code" />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('group')).not.toHaveAttribute('aria-busy');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(codeInputExamples)).toEqual([]);
  });
});

describe('insertedText', () => {
  it.each([
    ['1', '12', 'insertText', '2'],
    ['1', '123456', 'insertReplacementText', '123456'],
    ['1', '123456', undefined, '123456'],
    ['', '7', 'insertText', '7'],
  ])('prev %j raw %j (%s) inserts %j', (prev, raw, inputType, expected) => {
    expect(insertedText(prev, raw, inputType)).toBe(expected);
  });
});

describe('CodeInput autofill and controlled positions', () => {
  it('keeps the whole code when autofill replaces a filled first box', async () => {
    const onComplete = vi.fn();
    renderMaker(<CodeInput label="Code" onComplete={onComplete} />);
    await userEvent.click(box(0));
    await userEvent.keyboard('1');
    fireEvent.change(box(0), { target: { value: '123456' } });
    expect(code()).toBe('123456');
    expect(onComplete).toHaveBeenCalledWith('123456');
  });

  it('keeps a cleared middle box empty in controlled mode', async () => {
    function Positional(): JSX.Element {
      const [value, setValue] = useState('1234');
      return <CodeInput label="Code" length={4} value={value} onChange={setValue} />;
    }
    renderMaker(<Positional />);
    await userEvent.click(box(1));
    await userEvent.keyboard('{Backspace}');
    expect(boxes().map((b) => b.value)).toEqual(['1', '', '3', '4']);
  });

  it('follows an external value replacement in controlled mode', async () => {
    function Reset(): JSX.Element {
      const [value, setValue] = useState('12');
      return (
        <>
          <CodeInput label="Code" length={4} value={value} onChange={setValue} />
          <button type="button" onClick={() => setValue('')}>
            Reset
          </button>
        </>
      );
    }
    renderMaker(<Reset />);
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(code()).toBe('');
  });
});

describe('CodeInput composition', () => {
  const textCode = (onComplete: (code: string) => void) => (
    <CodeInput
      label="Code"
      length={4}
      pattern={/^[a-z]$/}
      inputMode="text"
      defaultValue="abc"
      onComplete={onComplete}
    />
  );

  it('waits for compositionend before committing or completing', () => {
    const onComplete = vi.fn();
    renderMaker(textCode(onComplete));
    fireEvent.compositionStart(box(3));
    fireEvent.input(box(3), { target: { value: 'd' }, isComposing: true });
    expect(box(3)).toHaveValue('d');
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.keyDown(box(3), { key: 'Enter', isComposing: true });
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.compositionEnd(box(3), { data: 'd' });
    expect(code()).toBe('abcd');
    expect(onComplete).toHaveBeenCalledWith('abcd');
  });

  it('commits once when an input event follows compositionend', () => {
    const onComplete = vi.fn();
    renderMaker(textCode(onComplete));
    fireEvent.input(box(3), { target: { value: 'd' }, isComposing: true });
    fireEvent.compositionEnd(box(3), { data: 'd' });
    fireEvent.input(box(3), { target: { value: 'd' } });
    expect(code()).toBe('abcd');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
