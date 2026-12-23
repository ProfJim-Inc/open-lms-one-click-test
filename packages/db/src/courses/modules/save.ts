import { type AuditActor, recordAudit, type Transaction } from '../../audit.js';
import { countsToRecord } from '../../audit-courses.js';
import { type Database } from '../../sign-in.js';
import { type CourseRow } from '../authoring.js';
import { settleCourse } from '../items/total.js';
import {
  copiedIn,
  type CopiedItem,
  type CopiedModule,
  type NotOffered,
  type SentModule,
} from './library.js';
import { countsOf, isUnchanged, type ModuleCounts, type ModulePlan, planModules } from './plan.js';
import { holdForItems } from './publish.js';
import { type ReadItem, type ReadModule, readModules, type ReadModules } from './read.js';
import { nextRevision } from './revision.js';
import {
  canBeFirstItem,
  canBeItem,
  canBePublished,
  closedItem,
  type IncomingItem,
  type IncomingModule,
  itemColumns,
  type NamedItem,
} from './values.js';
import { divide, writePlan } from './write.js';

export interface SavedModules {
  courseId: string;
  /** The one the author started from. */
  revision: number;
  modules: SentModule[];
}

/**
 * `modules_changed`: someone saved after the author read them. `started`: the course was never
 * divided, and now cannot be. `not_an_item`: it plays something that is not an item yet.
 * `unknown`: an id is not one of this course's.
 */
export type SaveRefusal =
  | 'not_found'
  | 'modules_changed'
  | 'started'
  | 'not_an_item'
  | 'unknown'
  | 'kind_in_use'
  | 'not_launchable';

/** `counts` is null when the list was the same as before, so nothing was written. */
export type SaveModulesResult =
  | { status: 'saved'; course: ReadModules; counts: ModuleCounts | null }
  | { status: 'not_openable'; item: NamedItem }
  | { status: 'not_offered'; at: NotOffered }
  | { status: SaveRefusal };

type HeldItems = ReadonlyMap<string, ReadItem>;
type HeldModule = Omit<ReadModule, 'items'> & { items: ReadItem[] };

interface Ready {
  plan: ModulePlan;
  modules: IncomingModule[];
}

/** The item as it should be, or undefined when it keeps something the course does not have. */
function filledIn({ content, ...item }: CopiedItem, held: HeldItems): IncomingItem | undefined {
  if (content) {
    return { ...item, ...itemColumns(content) };
  }
  const kept = held.get(item.id ?? '');
  if (!kept) {
    return undefined;
  }
  const { started: _started, ...values } = kept;
  return { ...values, ...item };
}

function allFilledIn(sent: readonly CopiedModule[], held: HeldItems): IncomingModule[] | undefined {
  const modules: IncomingModule[] = [];
  for (const module of sent) {
    const items = module.items.map((item) => filledIn(item, held));
    if (items.includes(undefined)) {
      return undefined;
    }
    modules.push({ ...module, items: items as IncomingItem[] });
  }
  return modules;
}

/** Compares what was sent with what is there. Nothing is written yet. */
function prepare(
  current: readonly HeldModule[],
  sent: readonly CopiedModule[],
  held: HeldItems,
): Ready | 'unknown' | 'kind_in_use' {
  const modules = allFilledIn(sent, held);
  // The one part of a course that was never divided gets its name now, which is a change.
  const stored = current.map((module) => ({ ...module, title: module.title ?? '' }));
  const plan = modules && planModules(stored, modules);
  if (!plan || 'unknown' in plan) {
    return 'unknown';
  }
  const kindFixed = plan.items.changed.some(({ id, kind }) => {
    const item = held.get(id);
    return item?.started === true && item.kind !== kind;
  });
  return kindFixed ? 'kind_in_use' : { plan, modules };
}

function refusalBefore(
  course: CourseRow,
  { canChange, modules }: ReadModules,
  revision: number,
): SaveRefusal | undefined {
  if (revision !== course.modulesRevision) {
    return 'modules_changed';
  }
  if (canChange) {
    return undefined;
  }
  return modules.every(({ items }) => items.every(canBeFirstItem)) ? 'started' : 'not_an_item';
}

async function write(
  tx: Transaction,
  course: CourseRow,
  plan: ModulePlan,
  held: HeldItems,
): Promise<ReadModules> {
  if (!course.hasModules) {
    await divide(tx, course, held.get(course.id));
  }
  const started = [...held.values()].filter((item) => item.started).map(({ id }) => id);
  await writePlan(tx, course, plan, new Set(started));
  if (course.published) {
    await settleCourse(tx, course.id);
  }
  return readModules(tx, await nextRevision(tx, course.id));
}

async function saveInto(
  tx: Transaction,
  actor: AuditActor,
  course: CourseRow,
  { revision, modules: sent }: SavedModules,
): Promise<SaveModulesResult> {
  const current = await readModules(tx, course);
  const refused = refusalBefore(course, current, revision);
  if (refused) {
    return { status: refused };
  }
  const copied = await copiedIn(tx, course.organisationId, sent);
  if (!Array.isArray(copied)) {
    return { status: 'not_offered', at: copied };
  }
  const modules = current.modules.map((one) => ({ ...one, items: one.items.filter(canBeItem) }));
  const held = new Map(modules.flatMap(({ items }) => items).map((i) => [i.id, i]));
  const ready = prepare(modules, copied, held);
  if (typeof ready === 'string') {
    return { status: ready };
  }
  // One that was there before stays while the course is unpublished: its author can take it out.
  const closed = closedItem(course.published ? ready.modules : [{ items: ready.plan.items.added }]);
  if (closed) {
    return { status: 'not_openable', item: closed };
  }
  if (course.published && !canBePublished(ready.modules)) {
    return { status: 'not_launchable' };
  }
  if (isUnchanged(ready.plan)) {
    return { status: 'saved', course: current, counts: null };
  }
  const saved = await write(tx, course, ready.plan, held);
  const counts = countsOf(ready.plan);
  const details = countsToRecord(counts);
  await recordAudit(tx, actor, { action: 'course.modules_changed', targetId: course.id, details });
  return { status: 'saved', course: saved, counts };
}

/** Makes the modules of a course the ones sent: all of it, or nothing. */
export const saveCourseModules = (
  db: Database,
  actor: AuditActor,
  saved: SavedModules,
): Promise<SaveModulesResult> =>
  db.transaction(async (tx) => {
    // Held to the end, and a launch asks for a share of the course: nobody starts an item or saves
    // another list between this look and the write.
    const course = await holdForItems(tx, actor.organisationId, saved.courseId);
    return course ? saveInto(tx, actor, course, saved) : { status: 'not_found' };
  });
