import 'server-only';
import {
  AttemptProgress,
  DEFAULT_PAGE_SIZE,
  ItemLaunchResponse,
  LaunchResponse,
  LearnerProfile,
  MyLearningSummary,
  Playback,
  PlaybackBody,
  ProgressReportBody,
} from '@open-lms/contracts';
import { z } from 'zod';
import { callApi, type ApiCallContext, type ApiResult } from './call';
import { MyCourse, MyCourseList } from './my-course';
import { MyOutline } from './my-outline';

const Id = z.guid();

const refused = <T>(code: 'not_found' | 'validation_failed', status: number): ApiResult<T> => ({
  ok: false,
  failure: { code, status, requestId: null },
});
// An id goes into the address of the call, so anything but an id never gets that far.
const noSuchThing = <T>(): ApiResult<T> => refused('not_found', 404);
const isId = (value: string): boolean => Id.safeParse(value).success;

/** One page of the signed-in person's courses, newest enrolment first. */
export function listMyCourses(
  cursor: string | undefined,
  context?: ApiCallContext,
): Promise<ApiResult<MyCourseList>> {
  return callApi(
    {
      method: 'GET',
      path: '/me/courses',
      query: { cursor, limit: String(DEFAULT_PAGE_SIZE) },
      shape: MyCourseList,
    },
    context,
  );
}

/** What all of the signed-in person's courses add up to. */
export const readMySummary = (context?: ApiCallContext): Promise<ApiResult<MyLearningSummary>> =>
  callApi({ method: 'GET', path: '/me/progress/summary', shape: MyLearningSummary }, context);

/** The signed-in person's job role, teams and skill levels. */
export const readMyProfile = (context?: ApiCallContext): Promise<ApiResult<LearnerProfile>> =>
  callApi({ method: 'GET', path: '/me/profile', shape: LearnerProfile }, context);

/** One of the person's courses, to draw its page. It only reads: nothing starts or completes. */
export async function readMyCourse(
  courseId: string,
  context?: ApiCallContext,
): Promise<ApiResult<MyCourse>> {
  if (!isId(courseId)) {
    return noSuchThing();
  }
  return callApi({ method: 'GET', path: `/me/courses/${courseId}`, shape: MyCourse }, context);
}

/** What one of the person's courses is made of, and how far they are in each item. Only reads. */
export async function readMyOutline(
  courseId: string,
  context?: ApiCallContext,
): Promise<ApiResult<MyOutline>> {
  if (!isId(courseId)) {
    return noSuchThing();
  }
  return callApi(
    { method: 'GET', path: `/me/courses/${courseId}/outline`, shape: MyOutline },
    context,
  );
}

/** Starts the person's attempt at one item of a course, or carries on with it. */
export async function launchItem(
  courseId: string,
  itemId: string,
  context?: ApiCallContext,
): Promise<ApiResult<ItemLaunchResponse>> {
  if (!isId(courseId) || !isId(itemId)) {
    return noSuchThing();
  }
  const path = `/me/courses/${courseId}/items/${itemId}/launch`;
  return callApi({ method: 'POST', path, shape: ItemLaunchResponse }, context);
}

/** Starts the person's attempt at a course or carries on with it, and says what to open. */
export async function launchCourse(
  courseId: string,
  context?: ApiCallContext,
): Promise<ApiResult<LaunchResponse>> {
  if (!isId(courseId)) {
    return noSuchThing();
  }
  return callApi(
    { method: 'POST', path: `/me/courses/${courseId}/launch`, shape: LaunchResponse },
    context,
  );
}

/** Reports how far a video has played. Only the position and the play time are ever sent. */
export async function reportProgress(
  attemptId: string,
  report: unknown,
  context?: ApiCallContext,
): Promise<ApiResult<AttemptProgress>> {
  if (!isId(attemptId)) {
    return noSuchThing();
  }
  const body = ProgressReportBody.strip().safeParse(report);
  if (!body.success) {
    return refused('validation_failed', 400);
  }
  return callApi(
    {
      method: 'POST',
      path: `/me/attempts/${attemptId}/progress`,
      body: body.data,
      shape: AttemptProgress,
    },
    context,
  );
}

/** A new address for the uploaded video of an open player, which the last one no longer plays. */
export async function renewPlayback(
  attemptId: string,
  request: unknown,
  context?: ApiCallContext,
): Promise<ApiResult<Playback>> {
  if (!isId(attemptId)) {
    return noSuchThing();
  }
  const body = PlaybackBody.strip().safeParse(request);
  if (!body.success) {
    return refused('validation_failed', 400);
  }
  return callApi(
    {
      method: 'POST',
      path: `/me/attempts/${attemptId}/playback`,
      body: body.data,
      shape: Playback,
    },
    context,
  );
}

/** "I have finished", for a course that completes on the learner's word. */
export async function confirmCompletion(
  attemptId: string,
  context?: ApiCallContext,
): Promise<ApiResult<AttemptProgress>> {
  if (!isId(attemptId)) {
    return noSuchThing();
  }
  return callApi(
    { method: 'POST', path: `/me/attempts/${attemptId}/complete`, shape: AttemptProgress },
    context,
  );
}
