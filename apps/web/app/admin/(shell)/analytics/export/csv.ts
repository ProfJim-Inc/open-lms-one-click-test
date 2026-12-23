/** A cell: words, a count, or nothing. */
export type Cell = string | number | null;

// A spreadsheet runs a cell that starts with one of these as a formula, also after spaces and in
// the wide forms some keyboards type. Names of teams and courses are typed by people.
const RUNS_AS_FORMULA = /^\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]|^[\t\r\n]/;

function cellText(cell: Cell): string {
  if (cell === null) {
    return '';
  }
  if (typeof cell === 'number') {
    return String(cell);
  }
  // The apostrophe makes it text; quotes keep commas and line breaks inside the cell.
  const text = RUNS_AS_FORMULA.test(cell) ? `'${cell}` : cell;
  return `"${text.replaceAll('"', '""')}"`;
}

// Without this mark Excel reads the file as an old code page and breaks every accent.
const UTF8_MARK = '\uFEFF';

/** The rows as a CSV file that a spreadsheet opens as plain text and numbers. */
export const toCsv = (rows: readonly (readonly Cell[])[]): string =>
  `${UTF8_MARK}${rows.map((row) => `${row.map(cellText).join(',')}\r\n`).join('')}`;
