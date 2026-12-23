import { type ListedPerson, type PersonLearning } from '@open-lms/contracts';
import {
  learningOf,
  teamsOf,
  type Database,
  type LearningOfPerson,
  type PersonRecord,
  type UnitScope,
} from '@open-lms/db';
import { type Principal } from '../auth/principal.js';
import { overUnits, scopeOf } from '../http/access.js';
import { shownPeople } from '../invites/shown.js';

const READ_PROGRESS = overUnits('progress.read');

const toLearning = ({ given, done, lastActiveAt }: LearningOfPerson): PersonLearning => ({
  given,
  done,
  lastActiveAt: lastActiveAt?.toISOString() ?? null,
});

interface Reader {
  principal: Principal;
  /** Whose people the caller may read. */
  scope: UnitScope;
}

/** A page of people with their teams and learning: one read for each, however many people. */
export async function listedPeople(
  db: Database,
  { principal, scope }: Reader,
  records: readonly PersonRecord[],
): Promise<ListedPerson[]> {
  const ids = records.map((record) => record.id);
  const people = await shownPeople(db, principal.organisationId, records);
  const teams = await teamsOf(db, scope, ids);
  const progress = scopeOf(principal, READ_PROGRESS);
  const learning = progress ? await learningOf(db, progress, ids) : undefined;
  return people.map((person) => {
    const found = learning?.get(person.id);
    return {
      ...person,
      teams: teams.get(person.id) ?? { items: [], total: 0 },
      learning: found ? toLearning(found) : null,
    };
  });
}
