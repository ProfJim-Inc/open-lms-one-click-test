// @vitest-environment node
import type { Overview } from '@open-lms/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchOverview } from '../../../../../_api/overview';
import { countLearners } from '../learners';

vi.mock('../../../../../_api/overview', () => ({ fetchOverview: vi.fn() }));

const NOW = '2026-12-01T09:00:00.000Z';
const NOT_BUILT = { state: 'not_built' } as const;
const FIGURES = { active: 1284, invited: 12, deactivated: 3 };
const answer = (people: Overview['people']) => ({
  ok: true as const,
  data: {
    asOf: NOW,
    period: { days: 30, from: NOW, to: NOW },
    people,
    learning: NOT_BUILT,
    courses: NOT_BUILT,
    overdue: NOT_BUILT,
    attention: [],
  },
});
const overview = vi.mocked(fetchOverview);
beforeEach(() => void overview.mockReset());

describe('how many can learn', () => {
  it('is every active person', async () => {
    overview.mockResolvedValue(
      answer({ state: 'ready', covers: { units: 'all' }, figures: FIGURES }),
    );
    expect(await countLearners()).toBe(1284);
  });

  it('does not keep the page waiting as long as other calls may', async () => {
    overview.mockResolvedValue(answer({ state: 'not_permitted' }));
    await countLearners();
    expect(overview.mock.calls[0]?.[0]).toBeLessThanOrEqual(2_000);
  });

  it('is unknown when the figures cover only some units', async () => {
    const units = ['0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03'];
    overview.mockResolvedValue(answer({ state: 'ready', covers: { units }, figures: FIGURES }));
    expect(await countLearners()).toBeNull();
  });

  it('is unknown when the caller may not see it, or it could not be read', async () => {
    overview.mockResolvedValue(answer({ state: 'not_permitted' }));
    expect(await countLearners()).toBeNull();
    overview.mockResolvedValue({ ok: false, kind: 'unavailable', reason: 'network' });
    expect(await countLearners()).toBeNull();
  });
});
