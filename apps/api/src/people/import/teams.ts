import { type UnitName } from '@open-lms/db';

/** The team a cell names, or why it cannot be told. */
export type FindTeam = (typed: string) => { id: string } | 'unknown_team' | 'ambiguous_team';

const STEP = '>';
// A name typed by hand and one from a sync can write the same letter in two ways.
const plain = (name: string): string => name.normalize('NFC').trim().toLowerCase();

/**
 * Finds teams by name, whatever the letter case. A name that several have is told apart by those
 * above it: "Sales > North". Names are read once, so a file of thousands asks nothing more.
 */
export function teamFinder(units: readonly UnitName[]): FindTeam {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const byName = new Map<string, UnitName[]>();
  for (const unit of units) {
    const name = plain(unit.name);
    byName.set(name, [...(byName.get(name) ?? []), unit]);
  }

  const isBelow = (unit: UnitName, above: readonly string[]): boolean => {
    let current: UnitName | undefined = unit;
    return above.every((name) => {
      current = byId.get(current?.parentId ?? '');
      return current !== undefined && plain(current.name) === name;
    });
  };
  const named = (typed: string): UnitName[] => {
    const whole = byName.get(plain(typed));
    if (whole) {
      return whole;
    }
    const [name, ...above] = typed.split(STEP).map(plain).reverse();
    return above.length === 0
      ? []
      : (byName.get(name) ?? []).filter((unit) => isBelow(unit, above));
  };

  return (typed) => {
    const [team, another] = named(typed);
    if (!team) {
      return 'unknown_team';
    }
    return another ? 'ambiguous_team' : { id: team.id };
  };
}
