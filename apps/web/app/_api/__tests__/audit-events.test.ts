// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { fetchRecentEvents } from '../audit-events';

describe('fetchRecentEvents', () => {
  it('asks the audit log for just the newest few', async () => {
    const page = { items: [], nextCursor: null };
    const send = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(page)));
    const context = { token: 'abc.def', baseUrl: 'http://api.test', fetch: send };
    expect(await fetchRecentEvents(5, context)).toEqual({ ok: true, data: page });
    expect(send.mock.calls[0]?.[0]).toBe('http://api.test/audit-events?limit=5');
  });
});
