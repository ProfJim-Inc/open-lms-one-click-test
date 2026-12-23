import type { LearningSummary, ReportCourse, UnitProgress } from '@open-lms/contracts';
import type { PeriodDays } from './address';

const WHOLE = 100;
/** Below this share the bar is gold, as the note beside the bars says. */
export const LOW_PERCENT = 60;

const COUNT = new Intl.NumberFormat('en-US');
export const countText = (count: number): string => COUNT.format(count);

/** A share in whole percent. Only nothing reads as 0% and only everything reads as 100%. */
export function percentOf(part: number, all: number): number | null {
  if (all === 0) {
    return null;
  }
  if (part === 0 || part >= all) {
    return part === 0 ? 0 : WHOLE;
  }
  return Math.min(WHOLE - 1, Math.max(1, Math.round((part / all) * WHOLE)));
}

export const UNKNOWN = '\u2014';
export const percentText = (percent: number | null): string =>
  percent === null ? UNKNOWN : `${percent}%`;

export interface Figure {
  label: string;
  value: string;
  note: string;
}

/** How a count compares with the period before it, in whole percent. */
export function changeText(now: number, before: number, days: PeriodDays): string {
  const than = `the ${days} days before`;
  if (before === 0) {
    return now === 0 ? `none in ${than} either` : `none in ${than}`;
  }
  const percent = Math.round((Math.abs(now - before) / before) * WHOLE);
  if (percent === 0) {
    return `about the same as ${than}`;
  }
  return `${now > before ? 'up' : 'down'} ${countText(percent)}% on ${than}`;
}

type Counts = Pick<LearningSummary, 'figures' | 'previous'>;

// The API counts active people over 7 and over 30 days only, so 90 days shows the 30 and says so.
function activeLearners({ figures }: Counts, days: PeriodDays): Figure {
  const week = days === '7';
  const { last7Days, last30Days } = figures.activeLearners;
  return {
    label: 'Active learners',
    value: countText(week ? last7Days : last30Days),
    note: `last ${week ? 7 : 30} days, with people deactivated since`,
  };
}

/** The figures of the page, in order. The completion rate is as things stand now. */
export function figuresOf(counts: Counts, days: PeriodDays): Figure[] {
  const { figures, previous } = counts;
  const { completed, enrolments } = figures.completion;
  return [
    {
      label: 'Enrolled',
      value: countText(figures.enrolled),
      note: changeText(figures.enrolled, previous.enrolled, days),
    },
    {
      label: 'Completed',
      value: countText(figures.completed),
      note: changeText(figures.completed, previous.completed, days),
    },
    {
      label: 'Completion rate',
      value: percentText(percentOf(completed, enrolments)),
      note:
        enrolments === 0
          ? 'no one is enrolled in a published course'
          : `${countText(completed)} of ${countText(enrolments)} enrolments`,
    },
    activeLearners(counts, days),
  ];
}

export interface ProgressBar {
  id: string;
  title: string;
  percent: number | null;
  low: boolean;
  caption: string;
}

const shareOf = (completed: number, all: number): Pick<ProgressBar, 'percent' | 'low'> => {
  const percent = percentOf(completed, all);
  return { percent, low: percent !== null && percent < LOW_PERCENT };
};

/** One team's bar: how many of the courses its people are enrolled in now are finished. */
export const teamBarOf = ({ id, name, enrolments, completed }: UnitProgress): ProgressBar => ({
  id,
  title: name,
  ...shareOf(completed, enrolments),
  caption:
    enrolments === 0
      ? 'No one enrolled'
      : `${countText(completed)} of ${countText(enrolments)} enrolments finished`,
});

/** One course's bar: how many of the people enrolled in it now have finished it. */
export function barOf({ id, title, published, learners, completed }: ReportCourse): ProgressBar {
  const people =
    learners === 0
      ? 'No one enrolled'
      : `${countText(completed)} of ${countText(learners)} finished`;
  return {
    id,
    title,
    ...shareOf(completed, learners),
    caption: published ? people : `Draft, ${people.toLowerCase()}`,
  };
}
