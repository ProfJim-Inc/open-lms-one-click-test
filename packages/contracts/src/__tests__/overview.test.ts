import { describe, expect, it } from 'vitest';
import { AttentionItem, Overview, OverviewQuery } from '../overview.js';

const UNIT = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const NOW = '2026-12-21T10:00:00.000Z';
const FROM = '2026-11-21T10:00:00.000Z';

const answer = {
  asOf: NOW,
  period: { days: 30, from: FROM, to: NOW },
  people: {
    state: 'ready',
    covers: { units: [UNIT] },
    figures: { active: 3, invited: 1, deactivated: 0 },
  },
  learning: { state: 'not_permitted' },
  courses: { state: 'ready', covers: { units: 'all' }, figures: { published: 2, draft: 1 } },
  overdue: { state: 'not_built' },
  attention: [{ kind: 'invited_not_signed_in', count: 1, olderThanDays: 14 }],
};

describe('the overview query', () => {
  it('counts over 30 days when no period is given', () => {
    expect(OverviewQuery.parse({})).toEqual({ days: 30 });
  });

  it.each(['7', '30', '90'])('takes %s days', (days) => {
    expect(OverviewQuery.parse({ days }).days).toBe(Number(days));
  });

  it.each(['0', '31', '7.0', ' 7', '-7', 'week', ''])('refuses %j days', (days) => {
    expect(OverviewQuery.safeParse({ days }).success).toBe(false);
  });
});

describe('the overview answer', () => {
  it('reads a whole answer back unchanged', () => {
    expect(Overview.parse(answer)).toEqual(answer);
  });

  it('drops figures from a group the caller may not see', () => {
    const leaked = { ...answer, learning: { state: 'not_permitted', figures: { enrolled: 4 } } };
    expect(Overview.parse(leaked).learning).toEqual({ state: 'not_permitted' });
  });

  it('refuses a ready group without its figures', () => {
    const missing = { ...answer, people: { state: 'ready', covers: { units: 'all' } } };
    expect(Overview.safeParse(missing).success).toBe(false);
  });

  it('refuses coverage of no unit at all', () => {
    const none = { ...answer, people: { ...answer.people, covers: { units: [] } } };
    expect(Overview.safeParse(none).success).toBe(false);
  });

  it('promises no figures for a part that is not designed yet', () => {
    const ready = { ...answer, overdue: { state: 'ready', covers: { units: 'all' }, figures: {} } };
    expect(Overview.safeParse(ready).success).toBe(false);
  });

  it('refuses a group left out', () => {
    const { overdue: _overdue, ...rest } = answer;
    expect(Overview.safeParse(rest).success).toBe(false);
  });

  it('refuses a negative or fractional count', () => {
    const negative = {
      ...answer,
      courses: { ...answer.courses, figures: { published: -1, draft: 0 } },
    };
    const fraction = {
      ...answer,
      courses: { ...answer.courses, figures: { published: 1.5, draft: 0 } },
    };
    expect(Overview.safeParse(negative).success).toBe(false);
    expect(Overview.safeParse(fraction).success).toBe(false);
  });

  it('keeps a rate between 0 and 1, or null when there is nothing to complete', () => {
    const learning = (rate: number | null) => ({
      ...answer,
      learning: {
        state: 'ready',
        covers: { units: 'all' },
        figures: {
          activeLearners: { last7Days: 0, last30Days: 0 },
          enrolled: 0,
          completed: 0,
          completion: { completed: 0, enrolments: 0, rate },
        },
      },
    });
    expect(Overview.safeParse(learning(null)).success).toBe(true);
    expect(Overview.safeParse(learning(0.25)).success).toBe(true);
    expect(Overview.safeParse(learning(1.01)).success).toBe(false);
  });
});

describe('an attention item', () => {
  it('is only sent with something to act on', () => {
    expect(AttentionItem.safeParse({ kind: 'invited_not_signed_in', count: 0 }).success).toBe(
      false,
    );
  });

  it('refuses a kind the screen would not know', () => {
    expect(AttentionItem.safeParse({ kind: 'everything_is_on_fire', count: 1 }).success).toBe(
      false,
    );
  });
});
