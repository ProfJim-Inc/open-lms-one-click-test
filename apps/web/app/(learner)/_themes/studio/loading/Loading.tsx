'use client';

import type { ComponentType, JSX } from 'react';
import { isKnownEmpty } from '../../known-empty';
import type { LoadingProps, LoadingScreen } from '../../types';
import { AnalyticsLoading } from './AnalyticsLoading';
import { CourseLoading } from './CourseLoading';
import { CoursesLoading } from './CoursesLoading';
import { HomeLoading } from './HomeLoading';
import { ItemLoading } from './ItemLoading';
import { NoticeLoading } from './NoticeLoading';
import { LoadingPage } from './pieces';
import { SettingsLoading } from './SettingsLoading';
import { UpskillLoading } from './UpskillLoading';

const SCREENS: Readonly<Record<LoadingScreen, ComponentType<Omit<LoadingProps, 'screen'>>>> = {
  home: HomeLoading,
  courses: CoursesLoading,
  course: CourseLoading,
  item: ItemLoading,
  upskill: UpskillLoading,
  analytics: AnalyticsLoading,
  settings: SettingsLoading,
  notice: NoticeLoading,
};

/** A page known to be empty is only a small card. With a coach the home is more than that. */
const shapeOf = ({ screen, hasCoach }: LoadingProps): LoadingScreen =>
  isKnownEmpty(screen) && !(screen === 'home' && hasCoach) ? 'notice' : screen;

export function Loading({ screen, ...rest }: LoadingProps): JSX.Element {
  const Screen = SCREENS[shapeOf({ screen, ...rest })];
  return (
    <LoadingPage>
      <Screen {...rest} />
    </LoadingPage>
  );
}
