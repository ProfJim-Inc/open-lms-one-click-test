import type { OrgUnit } from '@open-lms/contracts';
import type { Row } from './rows';

/** A pause this long starts a new word. */
export const TYPE_AHEAD_MS = 600;

export const isTyped = (key: string): boolean => key.length === 1 && key.trim() !== '';

/** The next unit after the focused row whose name starts with what was typed, going round once. */
export function matchAfter(
  rows: readonly Row[],
  units: Readonly<Record<string, OrgUnit>>,
  focused: string | null,
  typed: string,
): string | null {
  const at = Math.max(
    0,
    rows.findIndex((row) => row.key === focused),
  );
  // A second letter may still fit the row the first one found, so a longer word starts on it.
  const start = typed.length > 1 ? at : at + 1;
  const turned = [...rows.slice(start), ...rows.slice(0, start)];
  const wanted = typed.toLocaleLowerCase();
  const found = turned.find(
    (row) => row.kind === 'unit' && units[row.id]?.name.toLocaleLowerCase().startsWith(wanted),
  );
  return found?.key ?? null;
}
