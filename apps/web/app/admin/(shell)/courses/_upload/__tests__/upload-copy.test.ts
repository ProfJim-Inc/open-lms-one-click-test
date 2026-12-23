// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { keptFor } from '../upload-copy';

describe('how long an unfinished upload is kept', () => {
  const now = Date.parse('2026-12-22T10:00:00Z');
  const upload = (expiresAt: string) => ({
    uploadId: 'a',
    courseId: 'b',
    fileName: 'talk.mp4',
    byteSize: 1,
    partSize: 1,
    partCount: 1,
    receivedParts: [],
    state: 'uploading' as const,
    expiresAt,
  });

  it.each([
    ['2026-12-23T09:59:00Z', 'Kept for 23 more hours'],
    ['2026-12-22T11:30:00Z', 'Kept for 1 more hour'],
    ['2026-12-22T10:20:00Z', 'Kept for less than an hour'],
  ])('until %s: %s', (at, expected) => expect(keptFor(upload(at), now)).toBe(expected));
});
