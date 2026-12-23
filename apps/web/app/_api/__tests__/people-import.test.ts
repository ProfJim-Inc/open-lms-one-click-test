// @vitest-environment node
import { IMPORT_LIMITS } from '@open-lms/contracts';
import { describe, expect, it, vi } from 'vitest';
import { forwardImport, forwardImportCheck } from '../people-import';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const API = 'http://api.test';
const FILE = 'email\nana@example.com\n';
const RESULT = { added: 1, existing: 0, skipped: 0 };

const answering = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));
const session = (send: typeof fetch) => ({ token: 'token-abc', baseUrl: API, fetch: send });
const upload = (text: string, length = text.length) =>
  new Request('http://lms.test/x', {
    method: 'PUT',
    body: text,
    headers: { 'content-length': String(length) },
  });
const sent = (send: ReturnType<typeof answering>) => {
  const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
  const body = new TextDecoder().decode(init.body as ArrayBuffer);
  return { url, method: init.method, headers: init.headers, body };
};

describe('passing a file of people on to the API', () => {
  it('sends it as it is, and asks for the lines that cannot be used to be left out', async () => {
    const send = answering(200, RESULT);
    expect(await forwardImport(upload(FILE), session(send))).toEqual({ ok: true, data: RESULT });
    expect(sent(send)).toMatchObject({
      url: `${API}/people/import?skipRefused=true`,
      method: 'POST',
      headers: { authorization: 'Bearer token-abc', 'content-type': 'text/csv' },
      body: FILE,
    });
  });

  it('checks it at an address of its own', async () => {
    const send = answering(200, {
      counts: { new: 0, existing: 0, refused: 0 },
      encoding: 'utf-8',
      ignoredColumns: [],
      rows: [],
      rowsLeftOut: 0,
    });
    expect(await forwardImportCheck(upload(FILE), session(send))).toMatchObject({ ok: true });
    expect(sent(send).url).toBe(`${API}/people/import/check`);
  });

  it.each([
    [0, 'validation_failed', 400],
    [IMPORT_LIMITS.bytes + 1, 'payload_too_large', 413],
  ])('refuses a file of %d bytes without asking the API', async (length, code, status) => {
    const send = answering(200, RESULT);
    expect(await forwardImport(upload(FILE, length), session(send))).toMatchObject({
      failure: { code, status },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('hands on what the API names in a refusal', async () => {
    const details = [{ path: 'file.columns', message: 'x' }];
    const send = answering(400, {
      error: { code: 'validation_failed', message: 'x', requestId: 'req-1', details },
    });
    expect(await forwardImportCheck(upload(FILE), session(send))).toMatchObject({
      failure: { code: 'validation_failed', paths: ['file.columns'] },
    });
  });
});
