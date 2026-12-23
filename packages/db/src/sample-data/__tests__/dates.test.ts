import { describe, expect, it } from 'vitest';
import { daysBefore, ORGANISATION_MADE_DAYS_AGO, type SampleOptions } from '../context.js';
import { hasSignedIn, personAt } from '../people.js';
import { SECTIONS } from '../sections.js';
import { levels } from '../skills.js';
import { members, units } from '../units.js';

const TODAY = new Date('2026-12-21T00:00:00Z');
const indexOf = (id: string): number => Number.parseInt(id.slice(-12), 16);

type Row = Record<string, unknown>;

// Every date on every row the sample writes, with the person the row is about when it has one.
function* datesOf(options: SampleOptions) {
  for (const { name, rows } of SECTIONS) {
    for (const row of rows(options) as Iterable<Row>) {
      const owner = name === 'people' ? row.id : row.userId;
      for (const [field, value] of Object.entries(row)) {
        if (value instanceof Date) {
          yield { what: `${name}.${field}`, at: value.getTime(), owner };
        }
      }
    }
  }
}

describe.each([50, 3000])('the dates of %d people', (count) => {
  const options: SampleOptions = { people: count, today: TODAY };

  it('are never today or later, and never before the organisation was made', () => {
    const made = daysBefore(TODAY, ORGANISATION_MADE_DAYS_AGO).getTime();
    const wrong = [...datesOf(options)].filter(({ at }) => at >= TODAY.getTime() || at <= made);

    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it('put nothing of a person before they were added or after they left', () => {
    const wrong = new Set<string>();
    for (const { what, at, owner } of datesOf(options)) {
      if (typeof owner === 'string') {
        const person = personAt(indexOf(owner), options);
        const early = at < (person.createdAt?.getTime() ?? 0);
        const late = person.deactivatedAt ? at > person.deactivatedAt.getTime() : false;
        if (early || late) {
          wrong.add(`${what} is ${early ? 'before they were added' : 'after they left'}`);
        }
      }
    }

    expect([...wrong].sort()).toEqual([]);
  });

  it('make every unit after the unit above it, and seat nobody in a unit before it was made', () => {
    const at = (row: { createdAt?: Date }): number => row.createdAt?.getTime() ?? 0;
    const madeAt = new Map([...units(options)].map((u) => [u.id, at(u)]));
    const early = [...units(options)].filter(
      (u) => u.parentId && at(u) <= (madeAt.get(u.parentId) ?? Infinity),
    );
    const seated = [...members(options)].filter(
      (m) => at(m) <= (madeAt.get(m.orgUnitId) ?? Infinity),
    );

    expect(early.map((u) => u.name).slice(0, 5)).toEqual([]);
    expect(seated.slice(0, 5)).toEqual([]);
  });
});

describe('what only someone who has signed in can have', () => {
  it('is a skill level from an assessment, a coach or a roleplay', () => {
    const unseen = [...levels({ people: 3000, today: TODAY })].filter(
      (level) => !hasSignedIn(indexOf(level.userId)),
    );

    expect(unseen.length).toBeGreaterThan(100);
    expect([...new Set(unseen.map((level) => level.source))]).toEqual(['manual']);
  });
});
