import { z } from 'zod';
import { Cmi5Package } from './cmi5.js';
import { CourseContent, ItemContentInput } from './content.js';
import { CourseParams, NO_CONTROL, oneLine, Title } from './course.js';
import { ScormPackage } from './scorm.js';

export const MAX_COURSE_MODULES = 50;
export const MAX_MODULE_ITEMS = 100;
/** Over all modules together. */
export const MAX_COURSE_ITEMS = 200;
export const MAX_ITEM_DESCRIPTION_LENGTH = 500;

/** One or two plain lines, for an item of a course and of the library. */
export const ItemDescription = z
  .string()
  .trim()
  .max(MAX_ITEM_DESCRIPTION_LENGTH)
  .refine(oneLine, NO_CONTROL)
  .nullable();

const Revision = z.int().min(0);

export const ModuleParams = CourseParams.extend({ moduleId: z.guid() });
export type ModuleParams = z.infer<typeof ModuleParams>;

export const ItemParams = CourseParams.extend({ itemId: z.guid() });
export type ItemParams = z.infer<typeof ItemParams>;

/** One thing to do in a module. Its id stays the same for as long as it is kept, wherever it moves. */
export const CourseItem = z.object({
  id: z.guid(),
  title: z.string(),
  description: z.string().nullable(),
  content: CourseContent,
  /** Someone has opened it: its kind is then fixed, and removing it only hides it. */
  started: z.boolean(),
});
export type CourseItem = z.infer<typeof CourseItem>;

export const CourseModule = z.object({
  id: z.guid(),
  /** Null for the one part of a course that was never divided. */
  title: z.string().nullable(),
  items: z.array(CourseItem),
});
export type CourseModule = z.infer<typeof CourseModule>;

/**
 * What any course is made of, in order. A course that was never divided answers as one module with
 * one item, or with no modules when it is empty. That module and that item have the course's own id,
 * and keep it when the course is first saved with modules.
 */
export const CourseModules = z.object({
  courseId: z.guid(),
  /** One more after each change. A save sends back the one it started from. */
  revision: Revision,
  modules: z.array(CourseModule),
  /**
   * False while a save is refused, for a course that was never divided: people have started it, or
   * it plays something that cannot be an item yet, such as an LTI tool.
   */
  canChange: z.boolean(),
});
export type CourseModules = z.infer<typeof CourseModules>;

/**
 * With `id`, an item the course has; without, a new one. `content` is needed for a new item, and
 * left out it stays as it is. An uploaded package is always left out: it changes by an upload.
 */
export const SavedItem = z
  .strictObject({
    id: z.guid().optional(),
    /** Only a copy from the library can leave it out: it is then called what it is called there. */
    title: Title.optional(),
    /** Left out, an item has none, and a copy from the library has the one from there. */
    description: ItemDescription.optional(),
    content: ItemContentInput.optional(),
    /**
     * For a new item, in place of `content`: this item of the library is copied into the course.
     * A later change in the library does not reach it.
     */
    libraryItemId: z.guid().optional(),
  })
  .refine(({ id, content, libraryItemId }) => !libraryItemId || (id === undefined && !content), {
    path: ['libraryItemId'],
    message: 'Only a new item without content comes from the library',
  })
  .refine((item) => item.title !== undefined || item.libraryItemId !== undefined, {
    path: ['title'],
    message: 'An item needs a title',
  })
  .refine(
    ({ id, content, libraryItemId }) =>
      id !== undefined || content !== undefined || libraryItemId !== undefined,
    { path: ['content'], message: 'A new item needs content' },
  );
export type SavedItem = z.infer<typeof SavedItem>;

export const SavedModule = z.strictObject({
  id: z.guid().optional(),
  title: Title,
  items: z.array(SavedItem).max(MAX_MODULE_ITEMS),
});
export type SavedModule = z.infer<typeof SavedModule>;

const isRepeated = (ids: readonly (string | undefined)[]): boolean => {
  const given = ids.filter((id) => id !== undefined).map((id) => id.toLowerCase());
  return new Set(given).size < given.length;
};

/**
 * The whole list as it should be: what is left out is removed, and the order is the order here.
 * Answers 409 `modules_changed`, with nothing saved, when `revision` is not the current one.
 */
export const SaveModulesBody = z
  .strictObject({ revision: Revision, modules: z.array(SavedModule).max(MAX_COURSE_MODULES) })
  .refine(
    ({ modules }) =>
      modules.reduce((count, { items }) => count + items.length, 0) <= MAX_COURSE_ITEMS,
    { path: ['modules'], message: `A course holds at most ${MAX_COURSE_ITEMS} items` },
  )
  .refine(({ modules }) => !isRepeated(modules.map(({ id }) => id)), {
    path: ['modules'],
    message: 'A module is in the list twice',
  })
  .refine(({ modules }) => !isRepeated(modules.flatMap(({ items }) => items.map(({ id }) => id))), {
    path: ['modules'],
    message: 'An item is in the list twice',
  });
export type SaveModulesBody = z.infer<typeof SaveModulesBody>;

const uploadedTo = <Package extends z.ZodType>(uploaded: Package) =>
  z.object({
    /**
     * The item that plays it: the one it was sent to, or a new one at the end of the module, which
     * is called what the package is called.
     */
    itemId: z.guid(),
    package: uploaded,
    /** The course after the upload, with its new revision. It can hold others' changes too. */
    course: CourseModules,
  });

export const UploadedScormItem = uploadedTo(ScormPackage);
export type UploadedScormItem = z.infer<typeof UploadedScormItem>;

export const UploadedCmi5Item = uploadedTo(Cmi5Package);
export type UploadedCmi5Item = z.infer<typeof UploadedCmi5Item>;
