import { type orgUnitMembers, type orgUnits } from '../schema.js';
import { daysBefore, type SampleOptions } from './context.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from './ids.js';
import { inFirstDays, isImported } from './people.js';

type NewUnit = typeof orgUnits.$inferInsert;
type NewMember = typeof orgUnitMembers.$inferInsert;
type Kind = NewUnit['kind'];

const PLATFORM = 'platform';
const FINANCE = 'finance';

// Listed as a tree: a unit's parent is the nearest row above it that is one level less deep.
const CORE: readonly (readonly [key: string, kind: Kind, name: string, depth: number])[] = [
  ['operations', 'division', 'Operations', 0],
  ['field', 'division', 'Field Services', 1],
  ['north', 'team', 'North Depot', 2],
  ['south', 'team', 'South Depot', 2],
  ['care', 'team', 'Customer Care', 1],
  ['night', 'team', 'Night Shift', 2],
  ['product', 'division', 'Product', 0],
  ['design', 'team', 'Design', 1],
  ['engineering', 'team', 'Engineering', 1],
  [PLATFORM, 'team', 'Platform', 2],
  ['people-finance', 'division', 'People and Finance', 0],
  [FINANCE, 'team', 'Finance', 1],
  ['leadership', 'team', 'Leadership', 0],
];
const KEYS = CORE.map(([key]) => key);

function parentOf(index: number): number | undefined {
  for (let above = index - 1; above >= 0; above -= 1) {
    if (CORE[above][3] === CORE[index][3] - 1) {
      return above;
    }
  }
  return undefined;
}

/** The id of one of the hand-made units, by its key. */
export const unitId = (key: string): string => sampleId('unit', KEYS.indexOf(key));

// Who sits where among the first 50. Night Shift has nobody, on purpose.
const SEATS: readonly (readonly [key: string, seats: number])[] = [
  ['leadership', 3],
  ['care', 10],
  ['field', 1],
  ['north', 11],
  ['south', 4],
  ['product', 1],
  ['design', 3],
  ['engineering', 7],
  [PLATFORM, 2],
  [FINANCE, 4],
  ['people-finance', 1],
];
/** In no unit at all: the IT admin, one person who left, one who was only just invited. */
const UNPLACED: readonly number[] = [0, 23, 48];
/** Sits in Engineering and in Platform. */
export const IN_TWO_TEAMS = 40;
export const CAST = 50;

const CORE_SEAT: readonly (string | null)[] = (() => {
  const keys = SEATS.flatMap(([key, seats]) => Array.from({ length: seats }, () => key));
  let next = 0;
  return Array.from({ length: CAST }, (_, index) =>
    UNPLACED.includes(index) ? null : keys[next++],
  );
})();

// Past the first 50, people fill teams of 12, ten teams to a division.
const TEAM_SIZE = 12;
const TEAMS_PER_DIVISION = 10;
const SLOTS_PER_DIVISION = TEAMS_PER_DIVISION + 1;

const extraTeams = (people: number): number => Math.ceil(Math.max(0, people - CAST) / TEAM_SIZE);
const divisionIndex = (division: number): number => CORE.length + division * SLOTS_PER_DIVISION;
const teamIndex = (team: number): number =>
  divisionIndex(Math.floor(team / TEAMS_PER_DIVISION)) + 1 + (team % TEAMS_PER_DIVISION);

// The hand-made units were made one a day, each after the one above it; then the regions, and
// their teams the day after. All of it after the organisation and before the first person.
const CORE_MADE_DAYS_AGO = (index: number): number => 205 - index;
const REGION_MADE_DAYS_AGO = 190;

type UnitRow = Pick<NewUnit, 'kind' | 'name' | 'parentId'> & { madeDaysAgo: number };

function unit(index: number, { madeDaysAgo, ...row }: UnitRow, today: Date) {
  const createdAt = daysBefore(today, madeDaysAgo);
  // One unit came from the HR import, to show a unit a sync owns beside ones made by hand.
  const imported = index === KEYS.indexOf(FINANCE);
  return {
    id: sampleId('unit', index),
    organisationId: SAMPLE_ORGANISATION_ID,
    ...row,
    source: imported ? 'import' : 'manual',
    sourceId: imported ? 'dept-40' : null,
    createdAt,
    updatedAt: createdAt,
  } satisfies NewUnit;
}

export function* units({ people, today }: SampleOptions): Generator<NewUnit> {
  for (const [index, [, kind, name]] of CORE.entries()) {
    const above = parentOf(index);
    const parentId = above === undefined ? null : sampleId('unit', above);
    yield unit(index, { kind, name, parentId, madeDaysAgo: CORE_MADE_DAYS_AGO(index) }, today);
  }
  const teams = extraTeams(people);
  for (let team = 0; team < teams; team += 1) {
    const division = Math.floor(team / TEAMS_PER_DIVISION);
    const region = `Region ${division + 2}`;
    if (team % TEAMS_PER_DIVISION === 0) {
      const made = { kind: 'division', name: region, parentId: null } as const;
      yield unit(divisionIndex(division), { ...made, madeDaysAgo: REGION_MADE_DAYS_AGO }, today);
    }
    const name = `${region} team ${(team % TEAMS_PER_DIVISION) + 1}`;
    const parentId = sampleId('unit', divisionIndex(division));
    const madeDaysAgo = REGION_MADE_DAYS_AGO - 1;
    yield unit(teamIndex(team), { kind: 'team', name, parentId, madeDaysAgo }, today);
  }
}

/** The units a person sits in: usually one, sometimes none, now and then two. */
export function unitsOf(index: number, people: number): string[] {
  if (index < CAST) {
    const seat = CORE_SEAT[index];
    const own = seat ? [unitId(seat)] : [];
    return index === IN_TWO_TEAMS ? [...own, unitId(PLATFORM)] : own;
  }
  if (index % 97 === 0) {
    return [];
  }
  const team = Math.floor((index - CAST) / TEAM_SIZE);
  const own = [sampleId('unit', teamIndex(team))];
  const second = index % 40 === 0 && team + 1 < extraTeams(people);
  return second ? [...own, sampleId('unit', teamIndex(team + 1))] : own;
}

export function* members({ people, today }: SampleOptions): Generator<NewMember> {
  for (let index = 0; index < people; index += 1) {
    for (const [nth, orgUnitId] of unitsOf(index, people).entries()) {
      yield {
        orgUnitId,
        userId: sampleId('person', index),
        organisationId: SAMPLE_ORGANISATION_ID,
        source: isImported(index) ? 'import' : 'manual',
        // Seated in their first days, so someone who left was seated before leaving.
        createdAt: daysBefore(today, inFirstDays(index, index * 2 + nth, 60), 18 * 60),
      };
    }
  }
}
