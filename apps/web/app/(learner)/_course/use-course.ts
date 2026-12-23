'use client';

import type { AttemptProgress, LaunchResponse } from '@open-lms/contracts';
import { useCallback } from 'react';
import type { MyCourse } from '../../_api/my-course';
import { launch, readCourse, type ClientResult } from '../_client/learner-api';
import { useLive, type Midway, type Refusal } from './use-live';

/** What a player plays: a whole course, or one item of a course made of several. */
export type Playable = Pick<MyCourse, 'state' | 'available' | 'completedAt' | 'course' | 'attempt'>;

/** How far, 0 to 1. Something completed at a part of it, such as half a video, is all done. */
export const shareOf = ({ state, attempt }: Pick<Playable, 'state' | 'attempt'>): number =>
  state === 'completed' ? 1 : (attempt?.progress ?? 0);

export interface LivePlayable {
  /** It, as the server last described it. */
  course: Playable;
  /** Its address under `/me/courses/`. It also names it between the tabs of this browser. */
  at: string;
  /** Starts it or carries on with it. Only ever on the learner's press. */
  launch(): Promise<ClientResult<LaunchResponse>>;
  /** Reads it, and changes nothing here. */
  read(): Promise<ClientResult<Playable>>;
  /** Takes the server's answer about the attempt, from a launch, a report or a confirmation. */
  took(attempt: AttemptProgress): void;
  /** Reads it again, and shows what came. */
  refresh(): Promise<void>;
  /** A call was refused for good. */
  fail(failure: Refusal): void;
}

export interface LiveCourse extends LivePlayable {
  /** Set once the course can no longer be shown: the page becomes this message. */
  midway: Midway | null;
}

function withAttempt(course: MyCourse, attempt: AttemptProgress): MyCourse {
  const completedAt = course.completedAt ?? attempt.completedAt;
  return {
    ...course,
    attempt,
    completedAt,
    state: completedAt === null ? 'in_progress' : 'completed',
  };
}

const stateOf = (course: MyCourse): string => course.state;

/** One course on screen. Everything it shows comes from the server's answers, never from here. */
export function useCourse(source: MyCourse): LiveCourse {
  const at = source.course.id;
  const read = useCallback(() => readCourse(at), [at]);
  const start = useCallback(() => launch(at), [at]);
  const { now, midway, change, refresh, fail } = useLive(source, read, stateOf);
  const took = useCallback(
    (attempt: AttemptProgress) => change((course) => withAttempt(course, attempt)),
    [change],
  );
  return { course: now, at, launch: start, read, midway, took, refresh, fail };
}
