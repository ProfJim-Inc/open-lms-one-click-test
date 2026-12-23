import { PassThrough, Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { readUpload } from '../body.js';

const raw = (chunks: string[]) => {
  let opened: Readable | undefined;
  return {
    body: {
      length: undefined,
      open: () => (opened = Readable.from(chunks.map((chunk) => Buffer.from(chunk)))),
    },
    opened: () => opened,
  };
};

describe('readUpload', () => {
  it('reads a body of exactly the limit', async () => {
    expect((await readUpload(raw(['abc', 'de']).body, 5)).toString()).toBe('abcde');
  });

  it('stops reading once more arrives than the limit', async () => {
    const { body, opened } = raw(['abc', 'def', 'ghi']);
    await expect(readUpload(body, 5)).rejects.toMatchObject({ code: 'payload_too_large' });
    expect(opened()?.destroyed).toBe(true);
  });

  it('passes on why a body broke off', async () => {
    const body = { length: undefined, open: () => new PassThrough().destroy(new Error('gone')) };
    await expect(readUpload(body, 5)).rejects.toThrow('gone');
  });
});
