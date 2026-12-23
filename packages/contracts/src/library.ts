import { z } from 'zod';
import { ContentUrl, CourseContent, CourseContentInput } from './courses/content.js';
import { CourseListQuery, Title } from './courses/course.js';
import { ItemDescription } from './courses/modules.js';
import { pageOf } from './courses/paging.js';

/** A SCORM or cmi5 package is not here: its files belong to the course it was uploaded to. */
export const LIBRARY_KINDS = ['link', 'video', 'coach', 'roleplay'] as const;
export const LibraryKind = z.enum(LIBRARY_KINDS);
export type LibraryKind = z.infer<typeof LibraryKind>;

/** What learners can open inside a course today. A coach or roleplay only opens as a whole course. */
export const LIBRARY_KINDS_FOR_COURSES = [
  'link',
  'video',
] as const satisfies readonly LibraryKind[];

/** It becomes one segment of the launch address, so nothing in it can change the path. */
const TargetId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, 'Use letters, digits, - and _ only');

const ServerUrl = ContentUrl.refine(
  (url) => !/[?#]/.test(url),
  'Give the address of the server alone, with nothing after a ? or #',
);

/** A coach or roleplay runs on its own server: `url` is that server, `targetId` its id there. */
const launchedInput = <Kind extends 'coach' | 'roleplay'>(kind: Kind) =>
  z.strictObject({ kind: z.literal(kind), url: ServerUrl, targetId: TargetId });

// Named one by one: what else a course can hold stays out of the library until it is added here.
const [LinkInput, { shape: video }] = CourseContentInput.options;

export const LibraryContentInput = z.discriminatedUnion('kind', [
  LinkInput,
  z.strictObject({
    kind: z.literal('video'),
    url: ContentUrl,
    durationSeconds: video.durationSeconds,
    completionPercent: video.completionPercent,
  }),
  launchedInput('coach'),
  launchedInput('roleplay'),
]);
export type LibraryContentInput = z.infer<typeof LibraryContentInput>;

const [Link, Video, Coach, Roleplay] = CourseContent.options;
export const LibraryContent = z.discriminatedUnion('kind', [Link, Video, Coach, Roleplay]);
export type LibraryContent = z.infer<typeof LibraryContent>;

export const LibraryItemParams = z.object({ libraryItemId: z.guid() });
export type LibraryItemParams = z.infer<typeof LibraryItemParams>;

/** Null means no picture of its own. */
const Thumbnail = ContentUrl.nullable();

export const AddLibraryItemBody = z.strictObject({
  title: Title,
  description: ItemDescription.default(null),
  content: LibraryContentInput,
  thumbnailUrl: Thumbnail.default(null),
});
export type AddLibraryItemBody = z.infer<typeof AddLibraryItemBody>;

/** Only the fields sent change. `content` is replaced as a whole. */
export const UpdateLibraryItemBody = z
  .strictObject({
    title: Title.optional(),
    description: ItemDescription.optional(),
    content: LibraryContentInput.optional(),
    thumbnailUrl: Thumbnail.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), 'Nothing to change');
export type UpdateLibraryItemBody = z.infer<typeof UpdateLibraryItemBody>;

/**
 * Something an author can add to any course. Adding it copies it into the course: a change made
 * here later does not reach the courses that have it.
 */
export const LibraryItem = z.object({
  id: z.guid(),
  title: z.string(),
  description: z.string().nullable(),
  content: LibraryContent,
  thumbnailUrl: z.string().nullable(),
  /** How many courses have it now. One that has it twice counts once. */
  usedInCourses: z.int().min(0),
  /** Set while it is put away: the list leaves it out, and courses that have it keep it. */
  archivedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type LibraryItem = z.infer<typeof LibraryItem>;

const Flag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

/**
 * `archived=true` lists what was put away. Without it the list holds what is offered.
 * `forCourse=true` leaves out what learners cannot open inside a course yet.
 */
export const LibraryListQuery = CourseListQuery.pick({
  cursor: true,
  limit: true,
  search: true,
}).extend({
  kind: LibraryKind.optional(),
  archived: Flag,
  forCourse: Flag,
});
export type LibraryListQuery = z.infer<typeof LibraryListQuery>;

/** Newest first. `total` counts what fits the search and the type, over all pages. */
export const LibraryList = pageOf(LibraryItem).extend({ total: z.int().min(0) });
export type LibraryList = z.infer<typeof LibraryList>;
