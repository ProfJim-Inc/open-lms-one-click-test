import {
  MAX_COURSE_ITEMS,
  MAX_COURSE_MODULES,
  MAX_ITEM_DESCRIPTION_LENGTH,
  MAX_MODULE_ITEMS,
} from '@open-lms/contracts';
import type { FieldErrors } from '../_form/course-form';

export const quoted = (name: string): string => `“${name}”`;

export const EDITOR_COPY = {
  editor: 'Modules',
  module: (place: number): string => `Module ${place}`,
  moduleName: (place: number): string => `Name of module ${place}`,
  moduleLabel: (place: number, title: string): string => `Module ${place}: ${title}`,
  moduleActions: (place: number, title: string): string => `Actions for module ${place}, ${title}`,
  itemActions: (title: string): string => `Actions for ${title}`,
  newModule: 'New module',
  addItem: 'Add item',
  addItemTo: (title: string): string => `Add item to ${title}`,
  emptyTitle: 'Nothing in this module yet',
  emptyBody: 'Add a page, PDF, video or package.',
  change: 'Change',
  replace: 'Replace the package',
  up: 'Move up',
  down: 'Move down',
  elsewhere: 'Move to another module',
  remove: 'Remove',
  noLength: 'No length yet',
  addTitle: 'Add an item',
  changeTitle: 'Change the item',
  addTo: (title: string): string => `To ${quoted(title)}`,
  from: 'Where it comes from',
  fromLibrary: 'From library',
  fromNew: 'New link or file',
  kind: 'What is it?',
  kindFixed: 'People have opened it, so it stays what it is.',
  link: 'A page or PDF',
  video: 'A video',
  package: 'A SCORM or cmi5 package',
  title: 'Title',
  titleHint: 'What learners see. Without one, they see the address.',
  itemTitleHint: 'What learners see.',
  description: 'Description',
  descriptionHint: 'Optional. One or two lines.',
  into: 'Module',
  add: 'Add',
  added: 'Added',
  save: 'Save',
  cancel: 'Cancel',
  done: 'Done',
  another: 'Add another item',
  packageSaves: 'Everything you changed here is saved first.',
  packageSavesLive: 'Everything you changed here is saved first, so learners see it right away.',
  moveTitle: 'Move to another module',
  move: 'Move',
  removeItemTitle: (title: string): string => `Remove ${quoted(title)}?`,
  removePackage: 'You would have to upload its package again to get it back.',
  removeModuleTitle: (title: string): string => `Remove ${quoted(title)}?`,
  removeModule: (count: number): string =>
    count === 1 ? 'The item in it goes too.' : `The ${count} items in it go too.`,
} as const;

/** What a screen reader hears after a change. */
export const SAID = {
  moduleAdded: (place: number): string => `Module ${place} added.`,
  moduleRemoved: (title: string): string => `${title} removed.`,
  moduleMoved: (title: string, place: number, of: number): string =>
    `${title} is now module ${place} of ${of}.`,
  added: (title: string, module: string): string => `${title} added to ${module}.`,
  changed: (title: string): string => `${title} changed.`,
  removed: (title: string): string => `${title} removed.`,
  moved: (title: string, place: number, of: number, module: string): string =>
    `${title} is now item ${place} of ${of} in ${module}.`,
} as const;

export const LIMIT_COPY = {
  modules: `A course holds up to ${MAX_COURSE_MODULES} modules.`,
  course: `A course holds up to ${MAX_COURSE_ITEMS} items.`,
  module: `A module holds up to ${MAX_MODULE_ITEMS} items.`,
} as const;

/** The course form's errors, where they are about an item instead. */
export const ITEM_ERRORS: FieldErrors = {
  title: 'Give a title of up to 200 characters.',
  description: `Keep the description to ${MAX_ITEM_DESCRIPTION_LENGTH} characters or fewer.`,
};
