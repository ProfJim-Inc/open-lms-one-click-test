import type { LearnerProfile, MyLearningSummary } from '@open-lms/contracts';
import { percentOf } from '../_courses/course-row';
import type { CourseTotals, SkillProgress, Upskill } from './model';

const monthName = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });

/** What a person's courses add up to, as the page shows it. Every figure is the server's. */
export function totalsOf({
  courses,
  timeSpentSeconds,
  months,
  recent,
}: MyLearningSummary): CourseTotals {
  return {
    finished: courses.completed,
    inProgress: courses.inProgress,
    notStarted: courses.notStarted,
    timeSpentSeconds,
    months: months.map(({ month, completed }) => ({
      id: month,
      label: monthName.format(new Date(`${month}-01`)),
      finished: completed,
    })),
    recent: recent.map(({ courseId, title, state, progress, lastActivityAt }) => ({
      id: courseId,
      title,
      at: lastActivityAt,
      percent: state === 'completed' ? null : percentOf(progress),
    })),
  };
}

/** The skills of a profile. The API holds a level and a target for each, and no scores yet. */
export const skillsOf = ({ skills }: Pick<LearnerProfile, 'skills'>): SkillProgress[] =>
  skills.map(({ skillId, name, level, target }) => ({
    id: skillId,
    title: name,
    level: level ?? null,
    target: target ?? null,
    practice: null,
  }));

/** One skill of a profile. Nothing in the API says yet which courses or practice help with it. */
export function upskillOf(
  profile: Pick<LearnerProfile, 'skills'>,
  skillId: string,
): Upskill | undefined {
  const skill = skillsOf(profile).find(({ id }) => id === skillId);
  if (skill === undefined) {
    return undefined;
  }
  const { id, title, level, target } = skill;
  return {
    id,
    title,
    standing: { level, target },
    courses: [],
    coaches: [],
    roleplays: [],
    assessments: [],
  };
}
