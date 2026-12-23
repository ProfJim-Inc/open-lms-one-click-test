import { fileFault } from './fault.js';
import { recordsOf, type FileRecord } from './records.js';

export const COLUMNS = ['email', 'name', 'team', 'role'] as const;
export type Column = (typeof COLUMNS)[number];

const KNOWN_AS: ReadonlyMap<string, Column> = new Map([
  ['email', 'email'],
  ['e mail', 'email'],
  ['email address', 'email'],
  ['e mail address', 'email'],
  ['name', 'name'],
  ['full name', 'name'],
  ['display name', 'name'],
  ['team', 'team'],
  ['role', 'role'],
]);
const columnOf = (heading: string): Column | undefined =>
  KNOWN_AS.get(
    heading
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, ' '),
  );

const SEPARATORS = [',', ';', '\t'];
/** Excel reads this first line as the separator to use, and leaves it out. */
const SEPARATOR_LINE = /^sep=([,;\t])(?:\r\n|\r|\n)/i;
const SHOWN = { headings: 20, length: 100 };

export interface Table {
  /** Where each column is, and how many cells the first line names. */
  places: ReadonlyMap<Column, number>;
  width: number;
  ignored: string[];
  /** The people, after the line that names the columns. */
  records: Generator<FileRecord>;
}

const firstOf = (text: string, separator: string): string[] => {
  try {
    const { value } = recordsOf(text, separator).next() as { value?: FileRecord };
    return value?.cells ?? [];
  } catch {
    // Read with a separator that is not the file's, its quotes need not make sense.
    return [];
  }
};

function placesOf(headings: readonly string[]): Map<Column, number> {
  const places = new Map<Column, number>();
  headings.forEach((heading, at) => {
    const column = columnOf(heading);
    if (column && places.has(column)) {
      throw fileFault('file.columns', `The first line names the ${column} column twice`);
    }
    if (column) {
      places.set(column, at);
    }
  });
  return places;
}

// Excel can leave empty cells after the last heading.
const widthOf = (headings: readonly string[]): number =>
  headings.reduce((width, heading, at) => (heading.trim() === '' ? width : at + 1), 0);

/** Finds the separator and the columns, which may be in any order, from the file's first line. */
export function readTable(whole: string): Table {
  const told = SEPARATOR_LINE.exec(whole);
  const text = told ? whole.slice(told[0].length) : whole;
  if (text.trim() === '') {
    throw fileFault('file.empty', 'The file is empty');
  }
  const separator = (told ? [told[1]] : SEPARATORS).find((one) =>
    firstOf(text, one).some((heading) => columnOf(heading) === 'email'),
  );
  if (separator === undefined) {
    throw fileFault(
      'file.columns',
      'The first line has to name the columns, and one of them has to be "email"',
    );
  }
  const records = recordsOf(text, separator);
  const { cells: headings } = records.next().value as FileRecord;
  return {
    places: placesOf(headings),
    width: widthOf(headings),
    ignored: headings
      .map((heading) => heading.trim().slice(0, SHOWN.length))
      .filter((heading) => heading !== '' && columnOf(heading) === undefined)
      .slice(0, SHOWN.headings),
    records,
  };
}
