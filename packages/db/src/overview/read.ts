import { type Database } from '../sign-in.js';
import { type UnitScope } from '../unit-scope.js';
import { countCourses, type CourseCounts } from './courses.js';
import { countLearning, type LearningCounts } from './learning.js';
import { countInvitedSince, countPeople, type PeopleCounts } from './people.js';
import { inSnapshot, type Moment } from './snapshot.js';

/** How many days an invitation may wait before it needs attention. */
export const INVITED_ATTENTION_DAYS = 14;

/** What may be read for one caller. A part left out is not read at all. */
export interface OverviewAsk {
  organisationId: string;
  /** The period, in days back from the snapshot. */
  days: number;
  /** Whose people the caller may see (`people.read`). */
  people?: UnitScope;
  /** Whose learning the caller may see (`progress.read`). */
  learning?: UnitScope;
  /** Whether the caller may see the courses (`courses.manage`). */
  courses?: boolean;
}

export interface OverviewFigures {
  asOf: Date;
  from: Date;
  people?: PeopleCounts;
  invitedNotSignedIn?: number;
  learning?: LearningCounts;
  courses?: CourseCounts;
}

const since = ({ asOf, daysBefore }: Moment, days: number) => ({
  from: daysBefore(days),
  to: asOf,
});

/** Every figure the ask allows, read from one snapshot of the database. */
export function readOverview(db: Database, ask: OverviewAsk): Promise<OverviewFigures> {
  return inSnapshot(db, async (tx, moment) => {
    const figures: OverviewFigures = { asOf: moment.asOf, from: moment.daysBefore(ask.days) };
    if (ask.people) {
      figures.people = await countPeople(tx, ask.people);
      const addedBy = moment.daysBefore(INVITED_ATTENTION_DAYS);
      figures.invitedNotSignedIn = await countInvitedSince(tx, ask.people, addedBy);
    }
    if (ask.learning) {
      figures.learning = await countLearning(tx, ask.learning, {
        period: since(moment, ask.days),
        week: since(moment, 7),
        month: since(moment, 30),
      });
    }
    if (ask.courses) {
      figures.courses = await countCourses(tx, ask.organisationId);
    }
    return figures;
  });
}
