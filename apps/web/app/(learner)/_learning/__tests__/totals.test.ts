import { MyLearningSummary } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { COURSE_ID, learningSummary } from '../../../../test/learning';
import { sampleSummary } from '../sample-summary';
import { skillsOf, totalsOf, upskillOf } from '../totals';

describe('what the courses add up to', () => {
  it('shows the figures of the server as they are', () => {
    const courses = { total: 9, notStarted: 1, inProgress: 3, completed: 5 };
    expect(totalsOf(learningSummary({ courses, timeSpentSeconds: 300.5 }))).toMatchObject({
      finished: 5,
      inProgress: 3,
      notStarted: 1,
      timeSpentSeconds: 300.5,
      recent: [],
    });
  });

  it('names each month, in the order the server gives', () => {
    const months = [
      { month: '2026-12', completed: 2 },
      { month: '2027-01', completed: 1 },
    ];
    expect(totalsOf(learningSummary({ months })).months).toEqual([
      { id: '2026-12', label: 'Dec', finished: 2 },
      { id: '2027-01', label: 'Jan', finished: 1 },
    ]);
  });

  it('gives a course in progress its percent, rounded down, and a completed one none', () => {
    const lastActivityAt = '2026-12-20T09:00:00.000Z';
    const course = { courseId: COURSE_ID, title: 'Fire safety at work', lastActivityAt };
    const recent = [
      { ...course, state: 'in_progress' as const, progress: 0.339 },
      { ...course, state: 'completed' as const, progress: 1 },
    ];
    const shown = { id: COURSE_ID, title: 'Fire safety at work', at: lastActivityAt };
    expect(totalsOf(learningSummary({ recent })).recent).toEqual([
      { ...shown, percent: 33 },
      { ...shown, percent: null },
    ]);
  });
});

it('adds up the sample courses in the shape of the API', () => {
  const summary = sampleSummary(new Date('2026-12-22T10:00:00.000Z'));
  // Sample courses have readable names for ids, so only the ids differ from the real shape.
  const recent = summary.recent.map((course) => ({ ...course, courseId: COURSE_ID }));
  expect(MyLearningSummary.safeParse({ ...summary, recent }).error).toBeUndefined();
  const { total, notStarted, inProgress, completed } = summary.courses;
  expect(notStarted + inProgress + completed).toBe(total);
  expect(summary.months.at(-1)).toEqual({ month: '2026-12', completed: 1 });
  expect(summary.recent[0]?.state).toBe('completed');
});

describe('the skills of a profile', () => {
  const skills = [
    { skillId: 'both', name: 'Negotiation', level: 2, target: 4, gap: 2 },
    { skillId: 'level', name: 'Forecasting', level: 3 },
    { skillId: 'target', name: 'Objection handling', target: 3 },
  ];

  it('keeps the level and target the profile has, and never fills in one it lacks', () => {
    expect(skillsOf({ skills })).toEqual([
      { id: 'both', title: 'Negotiation', level: 2, target: 4, practice: null },
      { id: 'level', title: 'Forecasting', level: 3, target: null, practice: null },
      { id: 'target', title: 'Objection handling', level: null, target: 3, practice: null },
    ]);
  });

  it('opens a skill by its id, and nothing for a skill that is not in the profile', () => {
    expect(upskillOf({ skills }, 'both')).toMatchObject({ title: 'Negotiation', courses: [] });
    expect(upskillOf({ skills }, 'other')).toBeUndefined();
  });
});
