// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../test/me';
import { fetchRecentEvents } from '../../../_api/audit-events';
import { recentActivityFor } from '../recent-activity';

vi.mock('../../../_api/audit-events', () => ({ fetchRecentEvents: vi.fn() }));
const ask = vi.mocked(fetchRecentEvents);

beforeEach(() => ask.mockReset());

describe('recent activity for Home', () => {
  it.each(['manager', 'author'] as const)('never asks for the log for a %s', (role) => {
    expect(recentActivityFor(personWith(role))).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks for the five newest changes for a person who may read the log', async () => {
    ask.mockResolvedValue({ ok: true, data: { items: [], nextCursor: null } });
    expect(await recentActivityFor(personWith('admin'))).toEqual({ kind: 'ok', rows: [] });
    expect(ask).toHaveBeenCalledWith(5);
  });

  it('turns any failure into one state, without the reason', async () => {
    ask.mockResolvedValue({
      ok: false,
      failure: { code: 'internal', status: 500, requestId: 'req-1' },
    });
    expect(await recentActivityFor(personWith('admin'))).toEqual({ kind: 'failed' });
  });
});
