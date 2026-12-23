const END = 0x06054b50;
const END_BYTES = 22;
const MAX_COMMENT = 0xffff;
const LOCATOR_64 = 0x07064b50;
const LOCATOR_64_BYTES = 20;
const END_64 = 0x06064b50;
const END_64_BYTES = 56;
const ENTRY = 0x02014b50;
const ENTRY_BYTES = 46;
/** A signed zip has its signature after the last file of the list. */
const SIGNATURE = 0x05054b50;
const LARGE = 0xffffffff;
/** A list this long names far more files than the API takes. */
const MAX_LIST_BYTES = 64 * 1024 * 1024;

interface Place {
  at: number;
  size: number;
}

const view = async (file: Blob, from: number, to: number): Promise<DataView> =>
  new DataView(await file.slice(from, to).arrayBuffer());

/** Where the zip's last record starts within its tail; -1 when there is none. */
function endIn(tail: DataView): number {
  for (let at = tail.byteLength - END_BYTES; at >= 0; at -= 1) {
    const reachesEnd = () => at + END_BYTES + tail.getUint16(at + 20, true) === tail.byteLength;
    if (tail.getUint32(at, true) === END && reachesEnd()) {
      return at;
    }
  }
  return -1;
}

/** Zips made in the large format keep the place of the list in a record of its own. */
async function largePlace(file: Blob, tail: DataView, end: number): Promise<Place | null> {
  const locator = end - LOCATOR_64_BYTES;
  if (locator < 0 || tail.getUint32(locator, true) !== LOCATOR_64) {
    return null;
  }
  const at = Number(tail.getBigUint64(locator + 8, true));
  const record = await view(file, at, at + END_64_BYTES);
  return record.byteLength === END_64_BYTES && record.getUint32(0, true) === END_64
    ? { size: Number(record.getBigUint64(40, true)), at: Number(record.getBigUint64(48, true)) }
    : null;
}

async function listPlace(file: Blob): Promise<Place | null> {
  const from = Math.max(0, file.size - END_BYTES - MAX_COMMENT - LOCATOR_64_BYTES);
  const tail = await view(file, from, file.size);
  const end = endIn(tail);
  if (end === -1) {
    return null;
  }
  const place = { size: tail.getUint32(end + 12, true), at: tail.getUint32(end + 16, true) };
  return place.size === LARGE || place.at === LARGE ? largePlace(file, tail, end) : place;
}

function namesIn(list: DataView): string[] | null {
  const names: string[] = [];
  const text = new TextDecoder();
  let at = 0;
  const isSigned = () => at + 4 <= list.byteLength && list.getUint32(at, true) === SIGNATURE;
  while (at < list.byteLength && !isSigned()) {
    if (at + ENTRY_BYTES > list.byteLength || list.getUint32(at, true) !== ENTRY) {
      return null;
    }
    const length = list.getUint16(at + 28, true);
    const rest = list.getUint16(at + 30, true) + list.getUint16(at + 32, true);
    const start = at + ENTRY_BYTES;
    if (start + length + rest > list.byteLength) {
      return null;
    }
    names.push(text.decode(new Uint8Array(list.buffer, start, length)));
    at = start + length + rest;
  }
  return names;
}

/**
 * The names of the files in a zip, read from the list at its end, so only a few kilobytes of a
 * large file are touched. Null when it is not a zip, or not a whole one.
 */
export async function zipNames(file: Blob): Promise<string[] | null> {
  const place = await listPlace(file);
  if (!place || place.size > MAX_LIST_BYTES || place.at + place.size > file.size) {
    return null;
  }
  return namesIn(await view(file, place.at, place.at + place.size));
}
