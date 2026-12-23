import { useState } from 'react';

interface Draft {
  index: number;
  text: string;
}

/** IME text shown in one box until composition ends, so nothing commits mid-candidate. */
export function useCompositionDraft() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const show = (cells: readonly string[]): string[] =>
    cells.map((cell, i) => (draft && draft.index === i ? draft.text : cell));
  const compose = (index: number, text: string): void => setDraft({ index, text });
  const end = (): void => setDraft(null);
  return { show, compose, end };
}
