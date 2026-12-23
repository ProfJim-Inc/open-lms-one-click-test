import type { BrandLook } from '@open-lms/contracts';
import type { ComponentType, ReactNode } from 'react';
import type { MyCourse, MyCourseList } from '../../_api/my-course';
import type { EnabledConnection } from '../../_api/mcp-connection';
import type { Brand } from '../_home/brand';
import type { Coach, LearnerHome } from '../_home/model';
import type { Connector, Course, Learning, Upskill } from '../_learning/model';
import type { LearnerPath } from '../_learning/paths';

export type Section = 'home' | 'courses' | 'settings';

export interface LearnerPerson {
  name: string;
  /** True when some part of the admin area is open to this person, or waits for a one-time code. */
  hasAdminAccess: boolean;
}

/** What the account menu shows of the person beside their name. */
export interface LearnerAccount {
  email: string;
  /** False when a directory gives the name, or nobody could say. */
  canChangeName: boolean;
}

export interface ShellProps {
  /** Null while nobody is signed in: the theme then draws no menu, only its frame. */
  person: LearnerPerson | null;
  account?: LearnerAccount | null;
  brand: Brand;
  /** The organisation's own colors: see `learnerStyle`. Null leaves the theme's. */
  look: BrandLook | null;
  /** The organisation's own background picture; null leaves the theme's. */
  background: string | null;
  /** Where sign-out lives; null leaves "Sign out" off the menu. */
  signOutPath: string | null;
  /** The coach to reach from every page, or null when none is set. */
  coach?: Coach | null;
  children: ReactNode;
}

export interface NoticeProps {
  title: string;
  text: string;
}

export interface CoursesProps {
  /** The first page of the list. A theme asks for more with `useCoursePages`. */
  first: MyCourseList;
  /** Due dates by enrolment id, `YYYY-MM-DD`. Sample data only: the API has them for paths. */
  due?: Readonly<Record<string, string>>;
  /** Learning paths, most urgent first. Null when they could not be read. */
  paths?: readonly LearnerPath[] | null;
  /** The next course of the most urgent path, when `first` does not hold it. */
  next?: MyCourse | null;
}

/** The shapes a page can have while it loads. Pages with the same layout share one. */
export const LOADING_SCREENS = [
  'home',
  'courses',
  'course',
  'item',
  'upskill',
  'analytics',
  'settings',
  'notice',
] as const;
export type LoadingScreen = (typeof LOADING_SCREENS)[number];

export interface LoadingProps {
  screen: LoadingScreen;
  /** The coach comes from the settings, so the home knows before it loads whether there is one. */
  hasCoach?: boolean;
}

export interface SettingsProps {
  connectors: readonly Connector[];
  /** The name of the account the person just came back from connecting. */
  justConnected?: string;
  /** Set when the person may open the LMS from an AI assistant. */
  connection?: EnabledConnection;
}

/**
 * One look for the whole learner app. A theme brings its own components, so it can place
 * things differently, not only color them. Pages load the data and hand it over.
 */
export interface LearnerTheme {
  id: string;
  name: string;
  /**
   * The address of the picture behind every screen until an admin sets another, to load it early.
   * Null where there is none.
   */
  picture: string | null;
  /**
   * The frame around every screen: background, menu and account. It also colors the parts the
   * course player and the messages are built from, which every theme shares. A frame that keeps
   * something fixed at the bottom sets `--covered-bottom` to its height, for the players to fit.
   */
  Shell: ComponentType<ShellProps>;
  /** What a shared screen sits on, such as the course player. */
  Panel: ComponentType<{ children: ReactNode }>;
  Home: ComponentType<{ home: LearnerHome }>;
  /** Opens from "Upskill" on the home. */
  Upskill: ComponentType<{ upskill: Upskill }>;
  Courses: ComponentType<CoursesProps>;
  /** A course made of modules. Each item opens on a page of its own, with the shared player. */
  Course: ComponentType<{ course: Course }>;
  /** `skill` is the one to open first. Without it, all the person's courses together. */
  Analytics: ComponentType<{ learning: Learning; skill?: string }>;
  Settings: ComponentType<SettingsProps>;
  /** A short message in place of a screen, such as one that is not built yet. */
  Notice: ComponentType<NoticeProps>;
  /** The shape of a screen until it comes, at the same places. Nothing in it takes the focus. */
  Loading: ComponentType<LoadingProps>;
}
