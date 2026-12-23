// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { callApiFile } from '../call-file';

const ask = (send: typeof fetch, token: string | null = 'abc.def') =>
  callApiFile({ method: 'GET', path: '/file' }, { token, baseUrl: 'http://api.test', fetch: send });

describe('callApiFile', () => {
  it('gives the bytes as they came, the mark at the start included', async () => {
    const answer = await ask(vi.fn(async () => new Response('\ufeffa')));
    expect(answer.ok && [...new Uint8Array(answer.data)]).toEqual([0xef, 0xbb, 0xbf, 0x61]);
  });

  it('reads a refusal as any other call does', async () => {
    const body = { error: { code: 'query_too_broad', message: 'x', requestId: 'req-1' } };
    const answer = await ask(vi.fn(async () => Response.json(body, { status: 400 })));
    expect(answer).toMatchObject({
      ok: false,
      failure: { code: 'query_too_broad', status: 400, requestId: 'req-1' },
    });
  });

  it('does not pass on a file that was cut off', async () => {
    const cut = new ReadableStream({ start: (stream) => stream.error(new Error('gone')) });
    const answer = await ask(vi.fn(async () => new Response(cut)));
    expect(answer).toMatchObject({ ok: false, failure: { code: 'unreachable' } });
  });

  it('asks nothing for someone who is signed out', async () => {
    const send = vi.fn<typeof fetch>();
    expect(await ask(send, null)).toMatchObject({ failure: { code: 'unauthenticated' } });
    expect(send).not.toHaveBeenCalled();
  });
});
