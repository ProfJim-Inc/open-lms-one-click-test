// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { fetchSetup, putSetup } from '../setup';

const body = {
  name: 'North School',
  choices: { signIn: 'password', people: 'first-sign-in', content: 'empty' },
  version: 3,
} as const;

function answering(data: unknown, status = 200) {
  return {
    token: 'test',
    baseUrl: 'http://api.test',
    fetch: vi.fn<typeof fetch>().mockResolvedValue(Response.json(data, { status })),
  };
}

it('reads the current setup on the server without caching it', async () => {
  const setup = { name: 'School', version: 0, completedAt: null, choices: null };
  const session = answering({ ...setup, extra: true });
  expect(await fetchSetup(session)).toEqual({ ok: true, data: setup });
  expect(session.fetch).toHaveBeenCalledWith(
    'http://api.test/admin/setup',
    expect.objectContaining({ method: 'GET', cache: 'no-store' }),
  );
});

it('puts only the complete answers and the version read, and returns the new version', async () => {
  const saved = { ...body, completedAt: '2026-12-22T10:00:00Z', version: 4 };
  const session = answering(saved);
  expect(await putSetup(body, session)).toEqual({ ok: true, data: saved });
  expect(session.fetch).toHaveBeenCalledWith(
    'http://api.test/admin/setup',
    expect.objectContaining({ method: 'PUT', body: JSON.stringify(body) }),
  );
});

it('reports a 409 as a conflict without passing through server text', async () => {
  const session = answering({ error: { code: 'conflict', message: 'details' } }, 409);
  expect(await putSetup(body, session)).toEqual({ ok: false, kind: 'conflict' });
});
