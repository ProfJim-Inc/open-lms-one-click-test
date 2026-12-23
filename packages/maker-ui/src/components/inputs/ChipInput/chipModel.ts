export interface ChipRules {
  normalize: (text: string) => string;
  validate?: (text: string) => string | null;
  duplicateMessage: (text: string) => string;
}

export interface AddResult {
  chips: string[];
  /** Text left in the input: the first entry that failed, and any after it. */
  draft: string;
  problem: string | null;
}

/** Splits typed or pasted text on commas and new lines. */
export function splitEntries(text: string): string[] {
  return text.split(/[,\r\n]/);
}

function checkEntry(chips: readonly string[], entry: string, rules: ChipRules): string | null {
  if (chips.includes(entry)) {
    return rules.duplicateMessage(entry);
  }
  return rules.validate?.(entry) ?? null;
}

/** Adds entries in order, stopping at the first invalid or duplicate one. */
export function addEntries(
  chips: readonly string[],
  entries: readonly string[],
  rules: ChipRules,
): AddResult {
  const next = [...chips];
  // Keep the typed text alongside its normalized form, so a refused entry returns as typed.
  const items = entries
    .map((raw) => ({ raw: raw.trim(), entry: rules.normalize(raw) }))
    .filter(({ entry }) => entry !== '');
  for (const [index, { entry }] of items.entries()) {
    const problem = checkEntry(next, entry, rules);
    if (problem) {
      const draft = items.slice(index).map(({ raw }) => raw);
      return { chips: next, draft: draft.join(', '), problem };
    }
    next.push(entry);
  }
  return { chips: next, draft: '', problem: null };
}
