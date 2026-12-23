// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { aUnit } from '../../../../../../test/org-units';
import { ORG_UNIT_NAMES_IN_ORDER } from '@open-lms/contracts';
import { placeAmong, withInOrder } from '../unit-order';

const named = (...names: string[]) => names.map((name) => aUnit({ name }));
const one = (name: string) => aUnit({ name });
const byId = (units: ReturnType<typeof named>) =>
  Object.fromEntries(units.map((unit) => [unit.id, unit]));

describe('the order of units under one parent', () => {
  // The same names the API is tested with: a unit put in place here is where a reload shows it.
  it.each(ORG_UNIT_NAMES_IN_ORDER.map((name, at) => [name, at] as const))(
    'puts %s where the API lists it',
    (name, at) => {
      const units = named(...ORG_UNIT_NAMES_IN_ORDER);
      const unit = units[at] ?? one(name);
      const others = units.filter((other) => other !== unit).map((other) => other.id);
      const group = { ids: others, pinned: [], next: null };
      expect(withInOrder(group, byId(units), unit).ids).toEqual(units.map(({ id }) => id));
    },
  );

  it('falls back on the id for two units with one name, so it never flips', () => {
    const [low, high] = [one('Twin'), one('twin')].sort((a, b) => (a.id < b.id ? -1 : 1));
    const twins = named().concat(low ?? [], high ?? []);
    const placeOf = (unit: (typeof twins)[number], other: (typeof twins)[number]) =>
      placeAmong({ loaded: [other.id], units: byId(twins), hasMore: false }, unit);
    expect(twins.map((unit, at) => placeOf(unit, twins[1 - at] ?? unit))).toEqual([0, 1]);
  });
});

describe('the place of a unit among the loaded units of its group', () => {
  const [anchor, mill, quay] = [one('Anchor'), one('Mill'), one('Quay')];
  const loaded = [anchor.id, quay.id];
  const units = byId([anchor, mill, quay]);

  it('is before the first unit that sorts after it', () => {
    expect(placeAmong({ loaded, units, hasMore: false }, mill)).toBe(1);
  });

  it('is the end when every page is loaded and nothing sorts after it', () => {
    const zed = aUnit({ name: 'zed' });
    expect(placeAmong({ loaded, units, hasMore: false }, zed)).toBe(2);
  });

  it('is unknown past the loaded units while there are more pages', () => {
    const zed = aUnit({ name: 'zed' });
    expect(placeAmong({ loaded, units, hasMore: true }, zed)).toBeNull();
  });
});
