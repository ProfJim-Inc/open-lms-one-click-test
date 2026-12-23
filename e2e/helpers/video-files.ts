import { utimes, writeFile } from 'node:fs/promises';
import type { TestInfo } from '@playwright/test';
import { PART_BYTES } from '../mock-api/video-part-size';

const LAST_PART_BYTES = 1000;
const CHANGED = new Date('2026-12-01T09:00:00Z');
export const PARTS = 10;
export const VIDEO_BYTES = (PARTS - 1) * PART_BYTES + LAST_PART_BYTES;

const START = { mp4: '\0\0\0\x18ftypisom', mov: '\0\0\0\x14ftypqt  ', text: 'Only some words' };

/** Writes a file with the first bytes of its kind and nothing to watch, and returns its path. */
export async function aFile(
  testInfo: TestInfo,
  name: string,
  kind: keyof typeof START = 'mp4',
): Promise<string> {
  const bytes = Buffer.alloc(VIDEO_BYTES);
  bytes.write(START[kind], 'latin1');
  const path = testInfo.outputPath(name);
  await writeFile(path, bytes);
  await utimes(path, CHANGED, CHANGED);
  return path;
}
