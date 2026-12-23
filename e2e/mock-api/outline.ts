// A course made of modules, answered the way the contract says: its outline, and opening one item.
import type { ItemLaunchResponse, LaunchResponse, MyItem, MyOutline } from '@open-lms/contracts';
import { itemsOf, type MockEnrolment } from './courses.ts';
import {
  attemptOf,
  completionOf,
  courseRefusal,
  launchFound,
  NOT_FOUND,
  stateOf,
  type Answer,
} from './learning.ts';
import type { Session } from './sessions.ts';

function toItem(enrolment: MockEnrolment): MyItem {
  const { id, title, description, content } = enrolment.course;
  const completion = completionOf(content);
  if (content === null || completion === null) {
    throw new Error('an item always holds something');
  }
  return {
    id,
    title,
    description,
    kind: content.kind,
    durationSeconds: content.kind === 'video' ? content.durationSeconds : null,
    linkHost: content.kind === 'link' ? new URL(content.url).hostname : null,
    completion,
    state: stateOf(enrolment),
    attempt: attemptOf(enrolment),
  };
}

const byCourse = (session: Session, courseId: string): MockEnrolment | undefined =>
  session.enrolments.find((enrolment) => enrolment.course.id === courseId);

export function readOutline(session: Session, courseId: string): Answer {
  const found = byCourse(session, courseId);
  const refused = courseRefusal(found, courseId);
  if (refused || !found?.modules) {
    return refused ?? NOT_FOUND;
  }
  if (session.failOutlines > 0) {
    session.failOutlines -= 1;
    return { ok: false, failure: { status: 500, code: 'internal' } };
  }
  const items = itemsOf(found);
  const state = stateOf(found);
  const body: MyOutline = {
    courseId,
    title: found.course.title,
    state,
    completedAt: found.completedAt,
    available: found.course.published,
    itemCounts: {
      total: items.length,
      completed: items.filter((item) => item.completedAt !== null).length,
    },
    attempt: attemptOf(found),
    modules: found.modules.map(({ id, title, items: held }) => ({
      id,
      title,
      items: held.map(toItem),
    })),
  };
  return { ok: true, body };
}

export function launchItem(session: Session, courseId: string, itemId: string): Answer {
  const course = byCourse(session, courseId);
  const refused = courseRefusal(course, courseId);
  const item = course && itemsOf(course).find((held) => held.course.id === itemId);
  if (refused || !course || !item) {
    return refused ?? NOT_FOUND;
  }
  const answer = launchFound(session, item);
  if (!answer.ok) {
    return answer;
  }
  const { id, title } = item.course;
  const body: ItemLaunchResponse = {
    ...(answer.body as LaunchResponse),
    course: { id: courseId, title: course.course.title },
    item: { id, title },
  };
  return { ok: true, body };
}
