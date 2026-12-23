import { type Response } from 'express';

export const CSV_TYPE = 'text/csv';

// Where a spreadsheet may take text for a formula: at the start of a cell, and after anything
// that could end one, since some read `;` or a tab as the comma. The full-width forms count too.
// The blanks stop at a tab or line break, so a long run of those is read only once.
const FORMULA_START = /(^|[;,"\t\r\n])([^\S\t\r\n]*)(?=[=+\-@\uff1d\uff0b\uff0d\uff20])/g;
// Tells Excel the file is UTF-8, so names keep their accents.
const BYTE_ORDER_MARK = '\uFEFF';
const LINE_END = '\r\n';

/** One quoted cell. An apostrophe goes before what could run as a formula, so it stays text. */
export function csvCell(value: string | null): string {
  const text = (value ?? '').replaceAll(FORMULA_START, "$1$2'");
  return `"${text.replaceAll('"', '""')}"`;
}

export type CsvRow = readonly (string | null)[];

/** A CSV file with its header line, as RFC 4180 has it. */
export const toCsv = (header: CsvRow, rows: readonly CsvRow[]): string =>
  BYTE_ORDER_MARK + [header, ...rows].map((row) => row.map(csvCell).join(',') + LINE_END).join('');

/** Sends a CSV text as a file to save. */
export function sendCsv(res: Response, name: string, csv: string): void {
  res.attachment(name).type(`${CSV_TYPE}; charset=utf-8`).send(csv);
}
