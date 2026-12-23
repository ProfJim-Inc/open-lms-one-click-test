import { stat, writeFile } from 'node:fs/promises';
import type { TestInfo } from '@playwright/test';

const LOCAL = 0x04034b50;
const ENTRY = 0x02014b50;
const END = 0x06054b50;
/** More than the sockets between the browser and the mock API can hold back. */
export const LARGE_BYTES = 48 * 1024 * 1024;

export const SCORM = ['imsmanifest.xml', 'index.html', 'media/ladder.png'];
export const CMI5 = ['cmi5.xml', 'index.html'];

/** One record of a zip: its signature, the length of the name where the format has it, the name. */
function record(signature: number, size: number, lengthAt: number, name: string): Buffer {
  const head = Buffer.alloc(size);
  head.writeUInt32LE(signature, 0);
  head.writeUInt16LE(Buffer.byteLength(name), lengthAt);
  return Buffer.concat([head, Buffer.from(name)]);
}

/** A zip of empty files with these names, made larger by `padding` bytes that belong to none. */
function zipOf(names: readonly string[], padding: number): Buffer {
  const files = Buffer.concat([
    ...names.map((name) => record(LOCAL, 30, 26, name)),
    Buffer.alloc(padding),
  ]);
  const list = Buffer.concat(names.map((name) => record(ENTRY, 46, 28, name)));
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(files.length, 16);
  return Buffer.concat([files, list, end]);
}

/** Writes a zip that holds these names, and returns its path. */
export async function aZip(
  testInfo: TestInfo,
  name: string,
  names: readonly string[],
  padding = 0,
): Promise<string> {
  const path = testInfo.outputPath(name);
  await writeFile(path, zipOf(names, padding));
  return path;
}

export const sizeOf = async (path: string): Promise<number> => (await stat(path)).size;
