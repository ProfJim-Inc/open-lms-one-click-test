import { type ImportCheckResponse } from '@open-lms/contracts';
import { fileFault } from './fault.js';

export type Encoding = ImportCheckResponse['encoding'];

export interface Decoded {
  text: string;
  encoding: Encoding;
}

const startsWith = (bytes: Buffer, ...mark: number[]): boolean =>
  mark.every((byte, at) => bytes[at] === byte);

const read = (bytes: Buffer, label: string): string | undefined => {
  try {
    // `TextDecoder` takes off the mark at the start by itself.
    return new TextDecoder(label, { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
};

function decodeAs(bytes: Buffer): Decoded | undefined {
  const utf16 = [
    { label: 'utf-16le', marked: startsWith(bytes, 0xff, 0xfe) },
    { label: 'utf-16be', marked: startsWith(bytes, 0xfe, 0xff) },
  ].find(({ marked }) => marked);
  if (utf16) {
    const text = read(bytes, utf16.label);
    return text === undefined ? undefined : { text, encoding: 'utf-16' };
  }
  const text = read(bytes, 'utf-8');
  if (text !== undefined) {
    return { text, encoding: 'utf-8' };
  }
  // What Excel's plain "CSV" saves on Windows in Western Europe. Every byte means something in it.
  return { text: new TextDecoder('windows-1252').decode(bytes), encoding: 'windows-1252' };
}

/** The file's text. Excel saves a CSV in several encodings, and only some of them say which. */
export function decodeFile(bytes: Buffer): Decoded {
  const decoded = decodeAs(bytes);
  // No text holds a NUL; a workbook saved under the name of a CSV does.
  if (!decoded || decoded.text.includes('\0')) {
    throw fileFault('file.encoding', 'This is not a text file. Save it as CSV UTF-8.');
  }
  return decoded;
}
