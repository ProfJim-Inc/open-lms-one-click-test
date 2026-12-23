import { asc, eq } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';

const { courseItems, courseModules, courses } = schema;

type NewItem = typeof courseItems.$inferInsert;
type ItemValues = Omit<NewItem, 'organisationId' | 'courseId' | 'moduleId' | 'position'>;

export const LINK_ITEM = {
  kind: 'link',
  title: 'Read the guide',
  contentUrl: 'https://example.test/guide',
  completionRule: 'on_confirm',
} satisfies ItemValues;

export const VIDEO_ITEM = {
  kind: 'video',
  title: 'Watch the talk',
  contentUrl: 'https://example.test/talk.mp4',
  completionRule: 'watched_share',
  completionPercent: 90,
  durationSeconds: 600,
} satisfies ItemValues;

export const COACH_ITEM = {
  kind: 'coach',
  title: 'Practise with the coach',
  contentUrl: 'https://coach.example.test',
  completionRule: 'on_result',
  launchTargetId: 'coach-profile-7',
} satisfies ItemValues;

export const ROLEPLAY_ITEM = {
  kind: 'roleplay',
  title: 'Play the call',
  contentUrl: 'https://roleplay.example.test',
  completionRule: 'on_result',
  launchTargetId: 'agent-42',
} satisfies ItemValues;

export const SCORM_ITEM = {
  kind: 'scorm',
  title: 'Play the game',
  contentUrl: null,
  completionRule: 'content_reports',
} satisfies ItemValues;

export interface SeededModule {
  id: string;
  organisationId: string;
  courseId: string;
}

/** A module at the given place of a course. The course is marked as made of modules. */
export async function seedModule(
  db: Database,
  course: { organisationId: string; courseId: string },
  position = 0,
  title = `Module ${position + 1}`,
): Promise<SeededModule> {
  await db.update(courses).set({ hasModules: true }).where(eq(courses.id, course.courseId));
  const [row] = await db
    .insert(courseModules)
    .values({ ...course, position, title })
    .returning();
  return { id: row.id, organisationId: row.organisationId, courseId: row.courseId };
}

/** An item at the given place of a module: a link, unless the values say otherwise. */
export async function seedItem(
  db: Database,
  module: SeededModule,
  position = 0,
  values: Partial<NewItem> = {},
): Promise<string> {
  const { id: moduleId, organisationId, courseId } = module;
  const [row] = await db
    .insert(courseItems)
    .values({ ...LINK_ITEM, organisationId, courseId, moduleId, position, ...values })
    .returning();
  return row.id;
}

/** What the two tables hold for a course, in order. */
export const storedModules = {
  modulesOf: (db: Database, courseId: string) =>
    db
      .select()
      .from(courseModules)
      .where(eq(courseModules.courseId, courseId))
      .orderBy(asc(courseModules.position)),
  itemsOf: (db: Database, courseId: string) =>
    db
      .select()
      .from(courseItems)
      .where(eq(courseItems.courseId, courseId))
      .orderBy(asc(courseItems.moduleId), asc(courseItems.position)),
};
