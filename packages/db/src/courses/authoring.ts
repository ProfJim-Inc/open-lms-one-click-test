import { and, eq, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import { type AuditActor, recordAudit, type Transaction } from '../audit.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { recordChange, recordDetached } from './change-records.js';
import {
  contentColumns,
  withLiveTool,
  type CourseContentValues,
  type CourseKindName,
  type CourseRow,
} from './content-values.js';
import { publishModules } from './modules/publish.js';
import { type NamedItem } from './modules/values.js';
import { isCourseStarted } from './started.js';

export { type CourseContentValues, type CourseKindName, type CourseRow };

const { courses } = schema;

export interface NewCourse {
  title: string;
  description: string | null;
  category?: string | null;
  content: CourseContentValues | null;
  thumbnailUrl?: string | null;
}

const inOrganisation = (organisationId: string, id: string) =>
  and(eq(courses.id, id), eq(courses.organisationId, organisationId));

/** Undefined when the content names an LTI tool that is not registered or was removed. */
export function createCourse(
  db: Database,
  actor: AuditActor,
  values: NewCourse,
): Promise<CourseRow | undefined> {
  const { content, ...rest } = values;
  const { organisationId } = actor;
  return db.transaction(async (tx) => {
    const held = content && (await withLiveTool(tx, organisationId, content));
    if (content && !held) {
      return undefined;
    }
    const [course] = await tx
      .insert(courses)
      .values({ ...rest, organisationId, ...(held ? contentColumns(held) : {}) })
      .returning();
    await recordAudit(tx, actor, { action: 'course.created', targetId: course.id, details: {} });
    return course;
  });
}

export async function findCourse(
  db: Database,
  organisationId: string,
  id: string,
): Promise<CourseRow | undefined> {
  const [course] = await db.select().from(courses).where(inOrganisation(organisationId, id));
  return course;
}

export interface CourseChanges {
  title?: string;
  description?: string | null;
  category?: string | null;
  content?: CourseContentValues;
  /** Null takes the picture away. */
  thumbnailUrl?: string | null;
}

/**
 * `kind_in_use`: someone has started it. `not_launchable`: it is published and would be empty.
 * `no_file`: the content keeps an uploaded file the course does not have.
 * `has_modules`: its content is in its modules.
 */
export type CourseChangeResult =
  | { status: 'updated'; course: CourseRow }
  | { status: 'not_found' | 'no_such_tool' | ContentRefusal };

type ContentRefusal = 'kind_in_use' | 'not_launchable' | 'no_file' | 'has_modules';

const launchable = or(
  inArray(courses.kind, ['link', 'scorm', 'cmi5', 'coach', 'roleplay', 'lti']),
  and(eq(courses.kind, 'video'), isNotNull(courses.durationSeconds)),
);

const isLaunchable = (content: CourseContentValues): boolean =>
  content.kind !== 'video' ||
  content.contentUrl === undefined ||
  (content.durationSeconds ?? null) !== null;

/** What an author changed. A save that leaves the course as it was is no change. */
export const updateCourse = (
  db: Database,
  actor: AuditActor,
  id: string,
  changes: CourseChanges,
): Promise<CourseChangeResult> =>
  db.transaction(async (tx) => {
    const mine = inOrganisation(actor.organisationId, id);
    const [before] = await tx.select().from(courses).where(mine).for('update');
    const result = await changeCourse(tx, actor.organisationId, id, changes, actor);
    if (result.status === 'updated') {
      await recordChange(tx, actor, before, result.course);
    }
    return result;
  });

type CurrentCourse = Pick<CourseRow, 'kind' | 'published' | 'hasModules' | 'videoId'>;

async function contentRefused(
  tx: Transaction,
  id: string,
  current: CurrentCourse,
  content: CourseContentValues,
): Promise<ContentRefusal | undefined> {
  if (current.hasModules) {
    return 'has_modules';
  }
  if (content.contentUrl === undefined && current.videoId === null) {
    return 'no_file';
  }
  if (current.published && !isLaunchable(content)) {
    return 'not_launchable';
  }
  const newKind = current.kind !== null && current.kind !== content.kind;
  return newKind && (await isCourseStarted(tx, id)) ? 'kind_in_use' : undefined;
}

// It reads as the course's one item, so a save of its modules from before this change is refused.
const newContent = (content: CourseContentValues) => ({
  ...contentColumns(content),
  modulesRevision: sql`${courses.modulesRevision} + 1`,
});

/** The change on its own, for a transaction that has more to do. */
export async function changeCourse(
  tx: Transaction,
  organisationId: string,
  id: string,
  changes: CourseChanges,
  actor?: AuditActor,
): Promise<CourseChangeResult> {
  const { content, ...rest } = changes;
  // Held to the end, and a launch asks for a share of the same row: the kind cannot change
  // between this look at the attempts and the write.
  const { kind, published, hasModules, videoId } = courses;
  const [current] = await tx
    .select({ kind, published, hasModules, videoId })
    .from(courses)
    .where(inOrganisation(organisationId, id))
    .for('update');
  if (!current) {
    return { status: 'not_found' };
  }
  const held = content && (await withLiveTool(tx, organisationId, content));
  if (content && !held) {
    return { status: 'no_such_tool' };
  }
  const refused = held && (await contentRefused(tx, id, current, held));
  if (refused) {
    return { status: refused };
  }
  const [course] = await tx
    .update(courses)
    .set({ ...rest, ...(held ? newContent(held) : {}), updatedAt: sql`now()` })
    .where(inOrganisation(organisationId, id))
    .returning();
  if (actor && course.videoId === null) {
    await recordDetached(tx, actor, id, current.videoId);
  }
  return { status: 'updated', course };
}

/** `not_openable`: learners could not open this item, so nobody could finish the course. */
export type PublishResult = CourseChangeResult | { status: 'not_openable'; item: NamedItem };

const PUBLISHED = 'course.published';
const UNPUBLISHED = 'course.unpublished';

/** Undefined when it was so already, or may not be. */
const turn = (
  db: Database,
  actor: AuditActor,
  id: string,
  published: boolean,
): Promise<CourseRow | undefined> =>
  db.transaction(async (tx) => {
    const mine = inOrganisation(actor.organisationId, id);
    const [course] = await tx
      .update(courses)
      .set({ published, updatedAt: sql`now()` })
      .where(and(mine, ne(courses.published, published), published ? launchable : undefined))
      .returning();
    if (course) {
      const action = published ? PUBLISHED : UNPUBLISHED;
      await recordAudit(tx, actor, { action, targetId: id, details: {} });
    }
    return course;
  });

export async function setPublished(
  db: Database,
  actor: AuditActor,
  id: string,
  published: boolean,
): Promise<PublishResult> {
  const course = await turn(db, actor, id, published);
  if (course) {
    return { status: 'updated', course };
  }
  const found = await findCourse(db, actor.organisationId, id);
  if (published && found?.hasModules) {
    return publishModules(db, actor, id);
  }
  if (found?.published === published) {
    return { status: 'updated', course: found };
  }
  return { status: found ? 'not_launchable' : 'not_found' };
}
