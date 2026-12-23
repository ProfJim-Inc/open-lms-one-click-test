// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import { anLtiTool, aPastedTool, aTool, PASTED_KEY } from '../../../../../../../test/outside-tools';
import { loadTools } from '../load';

const api = vi.hoisted(() => ({ fetchLtiTools: vi.fn() }));
vi.mock('../../../../../../_api/lti-tools', () => api);

beforeEach(() => api.fetchLtiTools.mockReset());

const listing = (...items: unknown[]) =>
  api.fetchLtiTools.mockResolvedValue({ ok: true, data: { items, sharesPersonData: true } });

it('gives the tools, and whether people are named to them', async () => {
  listing(anLtiTool());
  expect(await loadTools()).toEqual({ kind: 'list', tools: [aTool()], sharesPersonData: true });
});

it('never gives the page a key that was pasted', async () => {
  listing(aPastedTool());
  const view = await loadTools();
  expect(view).toMatchObject({ tools: [{ keyUrl: null }] });
  expect(JSON.stringify(view)).not.toContain(PASTED_KEY);
});

it('tells switched off from a failure', async () => {
  api.fetchLtiTools.mockResolvedValueOnce({ ok: false, kind: 'off' });
  expect(await loadTools()).toEqual({ kind: 'off' });
  api.fetchLtiTools.mockResolvedValueOnce({ ok: false, kind: 'error', requestId: 'req-7' });
  expect(await loadTools()).toEqual({
    kind: 'problem',
    problem: { kind: 'error', requestId: 'req-7' },
  });
});
