import 'server-only';
import type { MyPath, MyPathDetail } from '@open-lms/contracts';
import { listMyPaths, readMyPath } from '../../_api/my-paths';
import type { MyCourse, MyCourseList } from '../../_api/my-course';
import { readMyCourse } from '../../_api/learning';
import { usesSample } from '../_home/uses-sample';

/** One learning path of the person, as the themes draw it. */
export type LearnerPath = Pick<
  MyPath,
  'id' | 'title' | 'dueAt' | 'overdue' | 'completedCourses' | 'totalCourses' | 'completedAt'
> & {
  /** In the order to take them. Of a path that was not read whole, only the next one. */
  courses: MyPathDetail['courses'];
};

/** Each path's courses are one more question to the API, so only the most urgent ones ask it. Those still to do go before the finished ones. */
const MAX_READ_WHOLE = 25;

function readFirst(paths: readonly MyPath[]): ReadonlySet<string> {
  const toDo = paths.filter(({ completedAt }) => completedAt === null);
  const finished = paths.filter(({ completedAt }) => completedAt !== null);
  return new Set([...toDo, ...finished].slice(0, MAX_READ_WHOLE).map(({ id }) => id));
}

async function wholeOf(path: MyPath, isRead: boolean): Promise<LearnerPath> {
  const { description: _description, nextCourse, ...facts } = path;
  const whole = isRead ? await readMyPath(path.id) : null;
  const next = nextCourse === null ? [] : [{ ...nextCourse, completedAt: null }];
  return { ...facts, courses: whole?.ok ? whole.data.courses : next };
}

/** The person's paths, most urgent first; null when they could not be read. */
export async function loadPaths(): Promise<readonly LearnerPath[] | null> {
  if (usesSample()) {
    return [];
  }
  const answer = await listMyPaths();
  if (!answer.ok) {
    return null;
  }
  const paths = answer.data.items;
  const read = readFirst(paths);
  return Promise.all(paths.map((path) => wholeOf(path, read.has(path.id))));
}

/**
 * The course to take next, when the first page of the courses does not hold it: a long path starts
 * further down that list. Null when it is there, or could not be read.
 */
export async function loadNextCourse(
  { items }: MyCourseList,
  paths: readonly LearnerPath[] | null,
): Promise<MyCourse | null> {
  const urgent = paths?.find(({ completedAt }) => completedAt === null);
  const next = urgent?.courses.find(({ completedAt }) => completedAt === null);
  if (next === undefined || items.some(({ course }) => course.id === next.id)) {
    return null;
  }
  const answer = await readMyCourse(next.id);
  return answer.ok ? answer.data : null;
}
