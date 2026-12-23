import { useRef, useState } from 'react';
import { useControllableState } from '../../internal';
import { addEntries, splitEntries } from './chipModel';
import type { ChipRules } from './chipModel';

const trim = (entry: string): string => entry.trim();
const already = (entry: string): string => `"${entry}" is already added.`;

export interface ChipListOptions extends Partial<ChipRules> {
  value?: readonly string[];
  defaultValue?: readonly string[];
  onChange?: (chips: string[]) => void;
}

function chipRules(options: ChipListOptions): ChipRules {
  return {
    normalize: options.normalize ?? trim,
    duplicateMessage: options.duplicateMessage ?? already,
    validate: options.validate,
  };
}

/** Chips, the draft text and the inline problem for a ChipInput. */
export function useChipList(options: ChipListOptions) {
  const { value, defaultValue = [], onChange } = options;
  const rules = chipRules(options);
  const [chips, setChips] = useControllableState<readonly string[]>({
    value,
    defaultValue,
    onChange: onChange ? (next) => onChange([...next]) : undefined,
  });
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const add = (text: string): void => {
    const result = addEntries(chips, splitEntries(text), rules);
    if (result.chips.length !== chips.length) {
      setChips(result.chips);
    }
    setDraft(result.draft);
    setProblem(result.problem);
  };
  const edit = (text: string): void => {
    setProblem(null);
    if (/[,\r\n]/.test(text)) {
      add(text);
    } else {
      setDraft(text);
    }
  };
  const remove = (index: number): void => {
    setChips(chips.filter((_, i) => i !== index));
    setProblem(null);
  };
  const removeAndFocus = (index: number): void => {
    remove(index);
    input.current?.focus();
  };
  return { chips, draft, problem, input, add, edit, remove, removeAndFocus };
}
