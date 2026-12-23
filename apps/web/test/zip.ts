const LOCAL = 0x04034b50;
const ENTRY = 0x02014b50;
const END = 0x06054b50;
const END_64 = 0x06064b50;
const LOCATOR_64 = 0x07064b50;
const SIGNATURE = 0x05054b50;

function record(size: number, fill: (view: DataView) => void): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  fill(new DataView(bytes.buffer));
  return bytes;
}

function joined(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const whole = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

const localOf = (name: Uint8Array): Uint8Array =>
  joined([
    record(30, (view) => {
      view.setUint32(0, LOCAL, true);
      view.setUint16(26, name.length, true);
    }),
    name,
  ]);

const entryOf = (name: Uint8Array): Uint8Array =>
  joined([
    record(46, (view) => {
      view.setUint32(0, ENTRY, true);
      view.setUint16(28, name.length, true);
    }),
    name,
  ]);

/** The 64-bit end of a list, and the record that says where that is. */
const end64 = (count: number, size: number, at: number): Uint8Array =>
  joined([
    record(56, (view) => {
      view.setUint32(0, END_64, true);
      view.setBigUint64(32, BigInt(count), true);
      view.setBigUint64(40, BigInt(size), true);
      view.setBigUint64(48, BigInt(at), true);
    }),
    record(20, (view) => {
      view.setUint32(0, LOCATOR_64, true);
      view.setBigUint64(8, BigInt(at + size), true);
    }),
  ]);

export interface ZipOptions {
  comment?: string;
  /** Written the way archivers do for very large zips. */
  zip64?: boolean;
  /** With a signature after the last file of the list. */
  signed?: boolean;
}

/** A zip of empty files with these names. */
export function zipOf(names: readonly string[], options: ZipOptions = {}): Uint8Array<ArrayBuffer> {
  const { comment = '', zip64 = false, signed = false } = options;
  const encoded = names.map((name) => new TextEncoder().encode(name));
  const files = joined(encoded.map(localOf));
  const signature = record(6, (view) => view.setUint32(0, SIGNATURE, true));
  const list = joined([...encoded.map(entryOf), ...(signed ? [signature] : [])]);
  const note = new TextEncoder().encode(comment);
  const end = record(22, (view) => {
    view.setUint32(0, END, true);
    view.setUint16(10, zip64 ? 0xffff : names.length, true);
    view.setUint32(12, zip64 ? 0xffffffff : list.length, true);
    view.setUint32(16, zip64 ? 0xffffffff : files.length, true);
    view.setUint16(20, note.length, true);
  });
  const large = zip64 ? [end64(names.length, list.length, files.length)] : [];
  return joined([files, list, ...large, end, note]);
}

export const zipFile = (names: readonly string[], options?: ZipOptions): File =>
  new File([zipOf(names, options)], 'course.zip', { type: 'application/zip' });
