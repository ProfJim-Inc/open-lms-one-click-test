// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserApi } from '../api';
import { putFile, type PutEnd } from '../put-file';

vi.mock('../put-file', () => ({ putFile: vi.fn() }));
afterEach(() => vi.clearAllMocks());

const answered = (status: number, json: unknown): PutEnd => ({
  kind: 'answered',
  good: status < 300,
  status,
  json,
});
const refusal = (code: string) => ({ error: { code, requestId: null } });
const part = { uploadId: 'a', partNumber: 2, bytes: new Blob(['x']) };

describe('what became of a part', () => {
  it.each([
    ['taken', answered(200, { partNumber: 2 }), { ok: true, data: null }],
    ['refused by the LMS', answered(401, refusal('unauthenticated')), 'unauthenticated'],
    ['too large for a proxy with a page of its own', answered(413, null), 'over_limit'],
    [
      'too large for a proxy behind the web app',
      answered(413, refusal('payload_too_large')),
      'over_limit',
    ],
    ['a page that is no answer', answered(502, null), 'unexpected'],
    ['a page of a proxy that refuses it', answered(403, null), 'blocked'],
    ['a proxy that asks to slow down', answered(429, null), 'unexpected'],
    ['lost', { kind: 'lost' } as const, 'unreachable'],
    ['a file that is gone', { kind: 'file_unreadable' } as const, 'file_unreadable'],
  ])('%s', async (_name, end, expected) => {
    vi.mocked(putFile).mockResolvedValue(end);
    const said = await browserApi.send(part, () => undefined, new AbortController().signal);
    expect(said).toEqual(typeof expected === 'string' ? { ok: false, code: expected } : expected);
  });
});
