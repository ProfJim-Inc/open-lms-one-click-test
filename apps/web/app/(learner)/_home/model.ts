import type { Standing } from '../_learning/model';

/** What the learner's home shows. Themes decide how it looks, never what it holds. */
export interface Skill {
  id: string;
  title: string;
  /** Latest score out of 100, or null before the first practice. */
  score: number | null;
  /** Their level and target in the profile, shown until there is a score. */
  standing?: Standing;
  href: string;
}

export interface Coach {
  name: string;
  /** Null when the coach has no picture: the theme draws something in its place. */
  image: string | null;
  /** What opens it. Null until one is connected: it shows, and says so. */
  href: string | null;
}

/** A course on the home, in the place of a skill. */
export interface CourseCard {
  id: string;
  title: string;
  state: 'not_started' | 'in_progress' | 'completed';
  /** How far, 0 to 100, or null before the start. */
  percent: number | null;
  href: string;
}

export interface LearnerHome {
  /** Null when no coach is linked: the theme then gives its space to the skills. */
  coach: Coach | null;
  skills: readonly Skill[];
  /** Shown while there are no skills. Null when they could not be read. */
  courses?: readonly CourseCard[] | null;
  /** They had courses and finished them all. Said when none is left to show as a card. */
  hasFinishedAll?: boolean;
}

export type SkillLevel = 'not_started' | 'needs_work' | 'on_track';

const ON_TRACK_FROM = 50;

/** Null when there is a level but no target to hold it against. */
export function levelOf({ score, standing }: Pick<Skill, 'score' | 'standing'>): SkillLevel | null {
  if (score !== null) {
    return score >= ON_TRACK_FROM ? 'on_track' : 'needs_work';
  }
  const { level, target } = standing ?? { level: null, target: null };
  if (level === null) {
    return 'not_started';
  }
  if (target === null) {
    return null;
  }
  return level >= target ? 'on_track' : 'needs_work';
}

export const LEVEL_LABELS: Readonly<Record<SkillLevel, string>> = {
  not_started: 'Not started',
  needs_work: 'Needs work',
  on_track: 'On track',
};
