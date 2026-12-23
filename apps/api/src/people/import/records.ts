import { fileFault } from './fault.js';

export interface FileRecord {
  /** The line it starts on; the first line of the file is 1. */
  line: number;
  cells: string[];
}

const QUOTE = '"';
const LINE_END = /\r\n|\r|\n/g;

const linesIn = (text: string): number => text.match(LINE_END)?.length ?? 0;

/**
 * The records of a CSV file, one at a time, without the empty ones. A cell in quotes may hold the
 * separator, a line break and a doubled quote. Quotes anywhere else are part of the text.
 */
export function* recordsOf(text: string, separator: string): Generator<FileRecord> {
  // One cell, and what ends it: the separator, a line end or the end of the file.
  const plain = new RegExp(`([^${separator}\\r\\n]*)(${separator}|\\r\\n|\\r|\\n|$)`, 'y');
  let at = 0;
  let line = 1;
  let record: FileRecord = { line, cells: [] };

  const quotedCell = (): string => {
    let end = text.indexOf(QUOTE, at + 1);
    // A doubled quote stands for one, and the cell goes on after it.
    while (end !== -1 && text[end + 1] === QUOTE) {
      end = text.indexOf(QUOTE, end + 2);
    }
    if (end === -1) {
      throw fileFault('file.quotes', `A quote opened on line ${line} is never closed`);
    }
    const inside = text.slice(at + 1, end);
    at = end + 1;
    line += linesIn(inside);
    return inside.replaceAll(QUOTE + QUOTE, QUOTE);
  };

  while (at < text.length || record.cells.length > 0) {
    const quoted = text[at] === QUOTE ? quotedCell() : '';
    plain.lastIndex = at;
    const [whole, rest, end] = plain.exec(text) ?? ['', '', ''];
    at += whole.length;
    record.cells.push(quoted + rest);
    if (end === separator) {
      continue;
    }
    if (record.cells.some((cell) => cell.trim() !== '')) {
      yield record;
    }
    line += linesIn(end);
    record = { line, cells: [] };
  }
}
