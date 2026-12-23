// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { hasTools, loadToolChoices } from '../load';

const api = vi.hoisted(() => ({ fetchToolChoices: vi.fn() }));
vi.mock('../../../../../_api/lti-tools', () => api);

const COACH = { id: '3f0a6f52-8a43-4c1c-9d0f-5d8c1b0f7a11', name: 'Practice coach' };
const answer = (items: unknown[]) =>
  api.fetchToolChoices.mockResolvedValue({ ok: true, data: { items } });

it('gives the tools to choose from', async () => {
  answer([COACH]);
  expect(await loadToolChoices()).toEqual({ kind: 'list', tools: [COACH] });
  expect(await hasTools()).toBe(true);
  answer([]);
  expect(await hasTools()).toBe(false);
});

it('says why there is no list, and offers no tool then', async () => {
  api.fetchToolChoices.mockResolvedValue({ ok: false, kind: 'error', requestId: 'req-7' });
  expect(await loadToolChoices()).toEqual({
    kind: 'problem',
    problem: { kind: 'error', requestId: 'req-7' },
  });
  expect(await hasTools()).toBe(false);
});
