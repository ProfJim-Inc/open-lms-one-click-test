import { and, asc, eq, isNull } from 'drizzle-orm';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import { type AttemptState } from '../attempt-state.js';
import { type CourseKindName } from '../authoring.js';
import { type LaunchRequest } from '../launch.js';
import {
  attemptStateOf,
  completionOf,
  findMyCourse,
  linkHostOf,
  type ItemCounts,
  type LearnerCompletion,
  type MyCourse,
  type MyCourseResult,
} from '../my-course.js';

const { attempts, courseItems, courseModules } = schema;

type LearnerState = MyCourse['state'];

/** An item as its learner sees it before opening it. The address comes only with a launch. */
export interface MyItem {
  id: string;
  title: string;
  description: string | null;
  kind: CourseKindName;
  durationSeconds: number | null;
  linkHost: string | null;
  completion: LearnerCompletion;
  state: LearnerState;
  attempt: AttemptState | null;
}

export interface MyModule {
  id: string;
  title: string | null;
  items: MyItem[];
}

export interface MyOutline {
  course: MyCourse;
  itemCounts: ItemCounts;
  modules: MyModule[];
}

export type MyOutlineResult =
  { status: 'found'; outline: MyOutline } | Exclude<MyCourseResult, { status: 'found' }>;

type ItemRow = typeof courseItems.$inferSelect;
type AttemptRecord = typeof attempts.$inferSelect;

const stateOf = (attempt: AttemptRecord | null): LearnerState => {
  if (attempt?.completedAt) {
    return 'completed';
  }
  return attempt ? 'in_progress' : 'not_started';
};

const toMyItem = (item: ItemRow, attempt: AttemptRecord | null): MyItem => ({
  id: item.id,
  title: item.title,
  description: item.description,
  kind: item.kind,
  durationSeconds: item.durationSeconds,
  linkHost: linkHostOf(item),
  completion: completionOf(item),
  state: stateOf(attempt),
  attempt: attemptStateOf(attempt),
});

async function modulesOf(db: Database, course: MyCourse): Promise<MyModule[]> {
  const rows = await db
    .select({
      moduleId: courseModules.id,
      moduleTitle: courseModules.title,
      item: courseItems,
      attempt: attempts,
    })
    .from(courseModules)
    .leftJoin(
      courseItems,
      and(
        eq(courseItems.moduleId, courseModules.id),
        eq(courseItems.courseId, courseModules.courseId),
        isNull(courseItems.removedAt),
      ),
    )
    .leftJoin(
      attempts,
      and(eq(attempts.enrolmentId, course.enrolmentId), eq(attempts.itemId, courseItems.id)),
    )
    .where(eq(courseModules.courseId, course.course.id))
    .orderBy(asc(courseModules.position), asc(courseItems.position));
  const modules = new Map<string, MyModule>();
  for (const { moduleId, moduleTitle, item, attempt } of rows) {
    const module = modules.get(moduleId) ?? { id: moduleId, title: moduleTitle, items: [] };
    modules.set(moduleId, module);
    if (item) {
      module.items.push(toMyItem(item, attempt));
    }
  }
  return [...modules.values()];
}

// A course that was never divided is one module with one item, and both have the course's id.
function asOneItem({ course, state, attempt }: MyCourse): MyModule[] {
  const { id, title, description, kind, durationSeconds, linkHost, completion } = course;
  if (kind === null || completion === null) {
    return [];
  }
  const item = { id, title, description, kind, durationSeconds, linkHost, completion };
  return [{ id, title: null, items: [{ ...item, state, attempt }] }];
}

/** What one of the person's courses is made of, and how far they are in each item. Only reads. */
export async function findMyOutline(
  db: Database,
  request: LaunchRequest,
): Promise<MyOutlineResult> {
  const result = await findMyCourse(db, request);
  if (result.status !== 'found') {
    return result;
  }
  const { course } = result;
  const modules = course.itemCounts ? await modulesOf(db, course) : asOneItem(course);
  // Counted from the items shown, so the two agree when the course changes between the reads.
  const items = modules.flatMap((module) => module.items);
  const completed = items.filter(({ state }) => state === 'completed').length;
  const itemCounts = { total: items.length, completed };
  return { status: 'found', outline: { course, itemCounts, modules } };
}
