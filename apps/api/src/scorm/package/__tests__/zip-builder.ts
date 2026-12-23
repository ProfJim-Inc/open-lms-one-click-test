import { crc32, deflateRawSync } from 'node:zlib';

/** One entry of a hand-built zip. Every field a hostile archive could lie about can be set. */
export interface ZipEntrySpec {
  name: string | Buffer;
  data?: Buffer | string;
  /** 0 stored, 8 deflate (default), anything else to test refusal. */
  method?: number;
  /** Sets the UTF-8 name flag. Default: true for string names. */
  utf8?: boolean;
  /** Written as the unpacked size instead of the real one. */
  declaredSize?: number;
  /** Unix mode (type and permissions) in the external attributes; marks the zip as made on Unix. */
  unixMode?: number;
  encrypted?: boolean;
  /** Points this entry's central record at the local data of an earlier entry. */
  sameDataAs?: number;
  /** Written instead of the packed data, as a damaged archive would hold it. */
  packed?: Buffer;
  /** Extra fields of the central record. */
  extra?: Buffer;
  /** Written as the position of the entry's local header instead of the real one. */
  headerAt?: number;
  /** Leaves the position to a zip64 extra field. */
  offsetInExtra?: boolean;
}

/** One extra field: its id, its length, its bytes. */
export const extraField = (id: number, data: Buffer): Buffer =>
  Buffer.concat([
    header([
      [id, 2],
      [data.length, 2],
    ]),
    data,
  ]);

interface Built {
  local: Buffer;
  central: (offset: number) => Buffer;
}

const UTF8_FLAG = 0x800;
const ENCRYPTED_FLAG = 0x1;
const UNIX = 3;

function header(fields: [number, 2 | 4][]): Buffer {
  const buffer = Buffer.alloc(fields.reduce((total, [, size]) => total + size, 0));
  let at = 0;
  for (const [value, size] of fields) {
    if (size === 2) {
      buffer.writeUInt16LE(value, at);
    } else {
      buffer.writeUInt32LE(value >>> 0, at);
    }
    at += size;
  }
  return buffer;
}

function flagsOf(spec: ZipEntrySpec): number {
  const utf8 = spec.utf8 ?? typeof spec.name === 'string';
  return (utf8 ? UTF8_FLAG : 0) | (spec.encrypted ? ENCRYPTED_FLAG : 0);
}

function buildEntry(spec: ZipEntrySpec): Built {
  const name = typeof spec.name === 'string' ? Buffer.from(spec.name) : spec.name;
  const raw = Buffer.from(spec.data ?? '');
  const method = spec.method ?? 8;
  const packed = spec.packed ?? (method === 8 ? deflateRawSync(raw) : raw);
  const flags = flagsOf(spec);
  const size = spec.declaredSize ?? raw.length;
  const crc = crc32(raw);
  const common: [number, 2 | 4][] = [
    [20, 2],
    [flags, 2],
    [method, 2],
    [0, 2],
    [0x21, 2],
    [crc, 4],
    [packed.length, 4],
    [size, 4],
    [name.length, 2],
  ];
  const extra = spec.extra ?? Buffer.alloc(0);
  const local = Buffer.concat([header([[0x04034b50, 4], ...common, [0, 2]]), name, packed]);
  const madeBy = spec.unixMode === undefined ? 20 : (UNIX << 8) | 20;
  const attributes = spec.unixMode === undefined ? 0 : spec.unixMode * 0x10000;
  const central = (offset: number) =>
    Buffer.concat([
      header([[0x02014b50, 4], [madeBy, 2], ...common, [extra.length, 2]]),
      header([
        [0, 2],
        [0, 2],
        [0, 2],
        [attributes, 4],
      ]),
      header([[spec.offsetInExtra ? 0xffffffff : (spec.headerAt ?? offset), 4]]),
      name,
      extra,
    ]);
  return { local, central };
}

/** A zip archive, byte for byte as specified. */
export function buildZip(specs: readonly ZipEntrySpec[]): Buffer {
  const locals: Buffer[] = [];
  const offsets: number[] = [];
  const centrals: Buffer[] = [];
  let at = 0;
  for (const spec of specs) {
    const built = buildEntry(spec);
    const reused = spec.sameDataAs === undefined ? undefined : offsets[spec.sameDataAs];
    if (reused === undefined) {
      offsets.push(at);
      locals.push(built.local);
      centrals.push(built.central(at));
      at += built.local.length;
    } else {
      offsets.push(reused);
      centrals.push(built.central(reused));
    }
  }
  const directory = Buffer.concat(centrals);
  const end = header([
    [0x06054b50, 4],
    [0, 2],
    [0, 2],
    [specs.length, 2],
    [specs.length, 2],
    [directory.length, 4],
    [at, 4],
    [0, 2],
  ]);
  return Buffer.concat([...locals, directory, end]);
}
