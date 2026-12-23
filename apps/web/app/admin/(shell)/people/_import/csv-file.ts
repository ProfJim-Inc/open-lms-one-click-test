import type { ImportRow } from '@open-lms/contracts';
import { REASONS } from '../_copy/import';

const NEEDS_QUOTES = /["\r\n,;\t]/;
// A spreadsheet runs a cell that starts with one of these as a formula.
const FORMULA = /^[=+\-@\t\r]/;
/** Tells Excel that the file is UTF-8. */
const BYTE_ORDER_MARK = '\uFEFF';

function cellOf(text: string): string {
  const plain = FORMULA.test(text) ? `'${text}` : text;
  return NEEDS_QUOTES.test(plain) ? `"${plain.replaceAll('"', '""')}"` : plain;
}

export const csvText = (rows: readonly (readonly string[])[]): string =>
  `${BYTE_ORDER_MARK}${rows.map((row) => row.map(cellOf).join(',')).join('\r\n')}\r\n`;

/**
 * The lines that were left out, as a file that can be fixed and imported as it is: the import
 * does not use the columns it does not know.
 */
export const leftOutRows = (rows: readonly ImportRow[]): string[][] => [
  ['line', 'reason', 'name', 'email', 'team', 'role'],
  ...rows.map(({ line, reason, displayName, email, team, role }) => [
    String(line),
    reason ? REASONS[reason] : '',
    displayName,
    email,
    team,
    role,
  ]),
];

/** Whether a cell of these lines gets the mark that keeps a spreadsheet from running it. */
export const hasMarks = (rows: readonly ImportRow[]): boolean =>
  leftOutRows(rows).some((cells) => cells.some((cell) => FORMULA.test(cell)));

/** Hands a file to the browser to save. */
export function saveCsv(name: string, rows: readonly (readonly string[])[]): void {
  const address = URL.createObjectURL(new Blob([csvText(rows)], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  // Some browsers read the address only after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}
