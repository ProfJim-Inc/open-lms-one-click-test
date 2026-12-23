import { useRef, useState } from 'react';
import type { ChangeEvent, ClipboardEvent, CompositionEvent, KeyboardEvent } from 'react';
import { clearBack, fillFrom, isComplete, keepAllowed, moveFor, toCells } from './codeModel';
import type { CodeStep } from './codeModel';
import { useCompositionDraft } from './useCompositionDraft';

export interface CodeBoxesOptions {
  length: number;
  value?: string;
  defaultValue?: string;
  onChange?: (code: string) => void;
  onComplete?: (code: string) => void;
  pattern: RegExp;
}

export interface BoxHandlers {
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onPaste: (event: ClipboardEvent<HTMLInputElement>) => void;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void;
}

interface BoxActions {
  cells: readonly string[];
  focus: (index: number) => void;
  apply: (step: CodeStep) => void;
  write: (index: number, text: string) => void;
  ime: ReturnType<typeof useCompositionDraft>;
}

/** Text a native input event added: the new char when appended, else the whole value. */
export function insertedText(prev: string, raw: string, inputType: string | undefined): string {
  const appended = inputType === 'insertText' && prev !== '' && raw.startsWith(prev);
  return appended ? raw.slice(prev.length) : raw;
}

function isTyped(event: KeyboardEvent): boolean {
  return event.key.length === 1 && !event.ctrlKey && !event.metaKey;
}

function keyAction(
  actions: BoxActions,
  index: number,
  event: KeyboardEvent<HTMLInputElement>,
): (() => void) | null {
  const target = moveFor(event.key, index, actions.cells.length);
  if (target !== null) {
    return () => actions.focus(target);
  }
  if (event.key === 'Backspace') {
    return () => actions.apply(clearBack(actions.cells, index));
  }
  return isTyped(event) ? () => actions.write(index, event.key) : null;
}

function keyDown(actions: BoxActions, index: number, event: KeyboardEvent<HTMLInputElement>): void {
  if (event.nativeEvent.isComposing) {
    return;
  }
  const run = keyAction(actions, index, event);
  if (run) {
    event.preventDefault();
    run();
  }
}

function boxHandlers(actions: BoxActions, index: number): BoxHandlers {
  return {
    onKeyDown: (event) => keyDown(actions, index, event),
    onPaste: (event) => {
      event.preventDefault();
      actions.write(index, event.clipboardData.getData('text'));
    },
    // Autofill and IME input that skips keydown; only an appended char drops the old one.
    onChange: (event) => {
      const { inputType, isComposing } = event.nativeEvent as Partial<InputEvent>;
      const raw = event.target.value;
      if (isComposing) {
        actions.ime.compose(index, raw);
      } else {
        actions.write(index, insertedText(actions.cells[index] ?? '', raw, inputType));
      }
    },
    onCompositionEnd: (event) => {
      const raw = event.currentTarget.value;
      actions.ime.end();
      actions.write(index, insertedText(actions.cells[index] ?? '', raw, 'insertText'));
    },
  };
}

/** State and keyboard model for a row of one-character boxes. */
export function useCodeBoxes(options: CodeBoxesOptions) {
  const { length, value, defaultValue = '', onChange, onComplete, pattern } = options;
  const [own, setOwn] = useState(() => toCells(value ?? defaultValue, length));
  // Keep local cells while the parent echoes them, so a cleared middle box stays empty.
  const cells = value === undefined || own.join('') === value ? own : toCells(value, length);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (index: number): void => refs.current[index]?.focus();
  const apply = (step: CodeStep): void => {
    const code = step.cells.join('');
    setOwn(step.cells);
    onChange?.(code);
    focus(step.focus);
    if (isComplete(step.cells)) {
      onComplete?.(code);
    }
  };
  const write = (index: number, text: string): void => {
    const allowed = keepAllowed(text, pattern);
    if (allowed) {
      apply(fillFrom(cells, index, allowed));
    }
  };
  const ime = useCompositionDraft();
  const actions: BoxActions = { cells, focus, apply, write, ime };
  return { cells: ime.show(cells), refs, handlers: (index: number) => boxHandlers(actions, index) };
}
