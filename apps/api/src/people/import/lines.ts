import { IMPORT_LIMITS, NewPersonBody, type ImportReason } from '@open-lms/contracts';
import { readTable, type Column } from './columns.js';
import { decodeFile, type Encoding } from './decode.js';
import { fileFault } from './fault.js';

/** One person of the file: the cells as typed, and what could be read from them alone. */
export interface ImportLine {
  line: number;
  cells: Record<Column, string>;
  /** Set when the line can be read far enough to know who it is about. */
  email?: string;
  /** Why it cannot, when it cannot. */
  problem?: ImportReason;
}

export interface ImportFile {
  encoding: Encoding;
  ignoredColumns: string[];
  lines: ImportLine[];
}

const Email = NewPersonBody.shape.email;

function whoIs(typed: string, seen: Set<string>): Pick<ImportLine, 'email' | 'problem'> {
  if (typed === '') {
    return { problem: 'no_email' };
  }
  const email = Email.safeParse(typed);
  if (!email.success) {
    return { problem: 'invalid_email' };
  }
  if (seen.has(email.data)) {
    return { problem: 'duplicate' };
  }
  seen.add(email.data);
  return { email: email.data };
}

/** Reads the whole file, or throws what is wrong with it as a whole. Nothing is looked up. */
export function readFile(bytes: Buffer): ImportFile {
  const { text, encoding } = decodeFile(bytes);
  const { places, width, ignored, records } = readTable(text);
  const seen = new Set<string>();
  const lines: ImportLine[] = [];
  for (const { line, cells } of records) {
    if (lines.length === IMPORT_LIMITS.lines) {
      throw fileFault('file.lines', `A file can hold at most ${IMPORT_LIMITS.lines} people`);
    }
    const cell = (column: Column): string => cells[places.get(column) ?? -1]?.trim() ?? '';
    const typed = {
      email: cell('email'),
      name: cell('name'),
      team: cell('team'),
      role: cell('role'),
    };
    const extra = cells.slice(width).some((more) => more.trim() !== '');
    const who = extra ? ({ problem: 'extra_cells' } as const) : whoIs(typed.email, seen);
    lines.push({ line, cells: typed, ...who });
  }
  if (lines.length === 0) {
    throw fileFault('file.empty', 'The file names its columns but no people');
  }
  return { encoding, ignoredColumns: ignored, lines };
}
