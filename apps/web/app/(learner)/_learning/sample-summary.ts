import { SUMMARY_MONTHS, SUMMARY_RECENT, type MyLearningSummary } from '@open-lms/contracts';
import { SAMPLE_COURSE_LIST } from './sample-list';

const MONTH_LENGTH = 7;

/** What the sample courses add up to, in the shape the API answers with. */
export function sampleSummary(now: Date): MyLearningSummary {
  const { items } = SAMPLE_COURSE_LIST;
  const countOf = (state: string): number => items.filter((item) => item.state === state).length;
  return {
    asOf: now.toISOString(),
    courses: {
      total: items.length,
      notStarted: countOf('not_started'),
      inProgress: countOf('in_progress'),
      completed: countOf('completed'),
    },
    timeSpentSeconds: 0,
    months: Array.from({ length: SUMMARY_MONTHS }, (_unused, index) => {
      const back = SUMMARY_MONTHS - 1 - index;
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back));
      const month = start.toISOString().slice(0, MONTH_LENGTH);
      return {
        month,
        completed: items.filter((item) => item.completedAt?.startsWith(month)).length,
      };
    }),
    recent: items
      .flatMap(({ course, state, attempt, completedAt }) =>
        state === 'not_started' || attempt === null
          ? []
          : [
              {
                courseId: course.id,
                title: course.title,
                state,
                progress: attempt.progress,
                lastActivityAt: completedAt ?? attempt.lastActivityAt,
              },
            ],
      )
      .toSorted((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
      .slice(0, SUMMARY_RECENT),
  };
}
