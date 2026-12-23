/** What the learner's other screens show. Themes decide how it looks, never what it holds. */
export interface CourseItem {
  id: string;
  title: string;
  /** What it is, in the learner's words: Video, Roleplay, Assessment. */
  kind: string;
  done: boolean;
  /** Begun, and not done yet. */
  started?: boolean;
  /** Where it opens. */
  href: string;
}

export interface CourseModule {
  id: string;
  title: string;
  /** The module to finish first, or null when this one is open. */
  opensAfter: string | null;
  items: readonly CourseItem[];
}

export interface Course {
  id: string;
  title: string;
  summary: string | null;
  /** `YYYY-MM-DD`. */
  due: string | null;
  /** The moment it was completed. It stays, also when an item is added later. */
  finishedOn: string | null;
  /** How far, 0 to 100, as the server counts it. Left out: the share of items done. */
  percent?: number;
  /** The score that earns the certificate, or null when there is none. */
  certificateAt: number | null;
  modules: readonly CourseModule[];
}

export interface Practice {
  id: string;
  title: string;
  date: string;
  /** Out of 100. */
  score: number;
}

/** Scored practice in one skill. */
export interface PracticeScores {
  sessions: number;
  average: number;
  /** Change since the first session, or null until there are two. */
  improvement: number | null;
  /** The latest sessions, oldest first. Never empty. */
  recent: readonly Practice[];
}

/** Where the person stands on a skill, from 1 to `TOP_LEVEL`. */
export interface Standing {
  /** Null until the skill was measured. */
  level: number | null;
  /** What their job role asks for, or null when it asks for nothing. */
  target: number | null;
}

/** The top of the scale in `SkillLevel` of the contracts. */
export const TOP_LEVEL = 5;

export interface SkillProgress extends Standing {
  id: string;
  title: string;
  /** Null while there are no scores for the skill. The API has none yet. */
  practice: PracticeScores | null;
}

export interface MonthFinished {
  /** `YYYY-MM`. */
  id: string;
  label: string;
  finished: number;
}

export interface RecentCourse {
  id: string;
  title: string;
  /** When the person was last in it. */
  at: string;
  /** How far, 0 to 100, or null once it is completed. */
  percent: number | null;
}

/** What the person's own courses add up to. */
export interface CourseTotals {
  finished: number;
  inProgress: number;
  notStarted: number;
  timeSpentSeconds: number;
  /** The latest months, oldest first, each with the courses finished in it. */
  months: readonly MonthFinished[];
  /** Newest first. */
  recent: readonly RecentCourse[];
}

export interface Learning {
  courses: CourseTotals;
  skills: readonly SkillProgress[];
}

export interface Connector {
  id: string;
  name: string;
  /** What is read from it. */
  text: string;
  /** Null when the project has no picture for it. */
  logo: string | null;
  /** There is something to disconnect, also while it needs attention. */
  connected: boolean;
  /** How it is doing, in a word or two; null while it is not connected, which its button says. */
  state: string | null;
  /** What the person should know or do; null when there is nothing to add. */
  detail: string | null;
  /** The person has to sign in again before anything new is read. */
  reconnect: boolean;
  /** The first read is running, so the state changes by itself. */
  reading: boolean;
}

export interface UpskillItem {
  id: string;
  title: string;
  text: string | null;
  href: string;
  /** What its button says. Left out: Start. */
  action?: 'Continue' | 'Open';
}

/** What helps with one skill, or what one course holds, by kind. The home opens it from "Upskill". */
export interface Upskill {
  id: string;
  title: string;
  /** Left out for a course: only a skill has a level. */
  standing?: Standing;
  courses: readonly UpskillItem[];
  coaches: readonly UpskillItem[];
  roleplays: readonly UpskillItem[];
  assessments: readonly UpskillItem[];
}

export interface CourseProgress {
  done: number;
  total: number;
  percent: number;
}

export function progressOf({
  modules,
  percent: counted,
}: Pick<Course, 'modules' | 'percent'>): CourseProgress {
  const items = modules.flatMap((module) => module.items);
  const done = items.filter((item) => item.done).length;
  const share = items.length === 0 ? 0 : Math.round((done / items.length) * 100);
  return { done, total: items.length, percent: counted ?? share };
}

/** The item to carry on with, else the first one still to do, in a module that is open. */
export function nextItemOf({ modules }: Pick<Course, 'modules'>): CourseItem | undefined {
  const toDo = modules
    .filter((module) => module.opensAfter === null)
    .flatMap((module) => module.items)
    .filter((item) => !item.done);
  return toDo.find((item) => item.started) ?? toDo[0];
}

const longDate = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const shortDate = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

export const longDay = (date: string): string => longDate.format(new Date(date));
export const shortDay = (date: string): string => shortDate.format(new Date(date));
