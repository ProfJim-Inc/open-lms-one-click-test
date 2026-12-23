// The modules of a course in the mock API: read, save and upload into, with the real one's rules.
import { randomUUID } from 'node:crypto';
import {
  SaveModulesBody,
  type Course,
  type CourseContent,
  type CourseItem,
  type CourseModule,
  type CourseModules,
  type SavedItem,
  type SavedModule,
} from '@open-lms/contracts';
import { failure, type Answer } from './answers.ts';
import { libraryContent } from './library.ts';
import { seedModules } from './modules-data.ts';

interface Divided {
  revision: number;
  modules: CourseModule[];
}
type Uploaded = Extract<CourseContent, { kind: 'scorm' | 'cmi5' }>;
/** Where a package goes: a new item of a module, or a new version for an item. */
export interface Place {
  kind: 'modules' | 'items';
  id: string;
}

const states = new Map<string, Map<string, Divided>>();

function dividedFor(token: string): Map<string, Divided> {
  const known = states.get(token);
  if (known) {
    return known;
  }
  const fresh = new Map(
    Object.entries(seedModules()).map(([id, modules]) => [id, { revision: 1, modules }]),
  );
  states.set(token, fresh);
  return fresh;
}

const itemsOf = (modules: readonly CourseModule[]): CourseItem[] =>
  modules.flatMap(({ items }) => items);
const opens = (content: CourseContent | null): boolean =>
  content !== null && (content.kind !== 'video' || content.durationSeconds !== null);

/** The API always says whether a video is a file. One sent without an address keeps its file. */
export function stored(
  content: Course['content'] | undefined,
  before: Course['content'] = null,
): Course['content'] {
  if (content?.kind === 'lti') {
    // The real API fills in the tool's own launch address.
    return { ...content, url: 'https://coach.example.org/lti/launch' };
  }
  if (content?.kind !== 'video') {
    return content ?? null;
  }
  return content.url === undefined && before?.kind === 'video'
    ? { ...before, completionPercent: content.completionPercent }
    : { ...content, file: null };
}

/** An uploaded video belongs to a whole course, so that one is never divided. */
const canDivide = ({ content }: Course): boolean =>
  content?.kind !== 'video' || content.file === null;

export const isDivided = (token: string, id: string): boolean => dividedFor(token).has(id);

/** Something to open, and each video with its length. */
export function canOpen(token: string, { id, content }: Course): boolean {
  const divided = dividedFor(token).get(id);
  const contents = divided ? itemsOf(divided.modules).map((item) => item.content) : [content];
  return contents.length > 0 && contents.every(opens);
}

/** Puts the counts on a course that is made of modules, where the list and its page read them. */
export function counted(token: string, course: Course): Course {
  const divided = dividedFor(token).get(course.id);
  if (!divided) {
    return course;
  }
  const { modules } = divided;
  const moduleCounts = { modules: modules.length, items: itemsOf(modules).length };
  return { ...course, content: null, moduleCounts };
}

/** A course that was never divided is one module with one item, and both have the course's id. */
function whole(course: Course, started: boolean): CourseModules {
  const { id, title, content } = course;
  const items = content === null ? [] : [{ id, title, description: null, content, started }];
  const modules = items.length === 0 ? [] : [{ id, title: null, items }];
  return { courseId: id, revision: 0, canChange: canDivide(course) && !started, modules };
}

export function readModules(token: string, course: Course, started: boolean): CourseModules {
  const divided = dividedFor(token).get(course.id);
  return divided
    ? { courseId: course.id, canChange: true, ...structuredClone(divided) }
    : whole(course, started);
}

const wordsOf = ({ title = '', description = null }: SavedItem) => ({ title, description });

/** What an item is sent with: its own content, or that of the library item it names. */
function sentContent(token: string, saved: SavedItem): CourseContent | undefined {
  const { content, libraryItemId } = saved;
  return libraryItemId ? libraryContent(token, libraryItemId) : (content as CourseContent);
}

/** Where the first item is that the library does not have. */
function notInLibrary(token: string, sent: readonly SavedModule[]): string | undefined {
  const paths = sent.flatMap(({ items }, at) =>
    items.flatMap(({ libraryItemId: id }, place) =>
      id && !libraryContent(token, id) ? [`modules.${at}.items.${place}.libraryItemId`] : [],
    ),
  );
  return paths[0];
}

/** The item as it is stored after a save. Null for an id the course does not have. */
function storedItem(
  token: string,
  before: readonly CourseItem[],
  saved: SavedItem,
): CourseItem | null {
  const { id } = saved;
  const known = before.find((item) => item.id === id);
  const content = stored(sentContent(token, saved)) ?? known?.content;
  return content && (id === undefined || known)
    ? { id: id ?? randomUUID(), ...wordsOf(saved), content, started: known?.started ?? false }
    : null;
}

/** The modules as they are stored after a save. Null when one of the ids is not the course's. */
function storedModules(
  token: string,
  now: CourseModules,
  sent: readonly SavedModule[],
): CourseModule[] | null {
  const before = itemsOf(now.modules);
  const isKnown = ({ id }: SavedModule) =>
    id === undefined || now.modules.some((known) => known.id === id);
  const modules = sent.map((module) => {
    const items = module.items.map((item) => storedItem(token, before, item));
    return { id: module.id ?? randomUUID(), title: module.title, items };
  });
  const isWhole = modules.every(({ items }) => !items.includes(null));
  return isWhole && sent.every(isKnown)
    ? modules.map((module) => ({ ...module, items: module.items.filter((item) => item !== null) }))
    : null;
}

/** People have opened an item, so it stays what it is; and a published course stays one to open. */
function isRefused(course: Course, now: CourseModules, next: readonly CourseModule[]): boolean {
  const after = itemsOf(next);
  const kindChanged = itemsOf(now.modules).some(({ id, started, content }) => {
    const kept = after.find((item) => item.id === id);
    return started && kept !== undefined && kept.content.kind !== content.kind;
  });
  const isOpen = after.length > 0 && after.every(({ content }) => opens(content));
  return !now.canChange || kindChanged || (course.published && !isOpen);
}

export function saveModules(
  token: string,
  course: Course,
  started: boolean,
  given: unknown,
): Answer {
  const bad = failure('validation_failed', [{ path: 'body.modules', message: 'mock: bad' }]);
  const read = SaveModulesBody.safeParse(given);
  if (!read.success) {
    return bad;
  }
  const now = readModules(token, course, started);
  // First of all: an item someone else removed is not a mistake in what was sent.
  if (read.data.revision !== now.revision) {
    return failure('modules_changed');
  }
  const path = notInLibrary(token, read.data.modules);
  if (path) {
    return failure('library_item_unavailable', [{ path, message: 'mock: not offered' }]);
  }
  const next = storedModules(token, now, read.data.modules);
  if (next === null) {
    return bad;
  }
  return isRefused(course, now, next)
    ? failure('conflict')
    : keep(token, course, { revision: now.revision + 1, modules: next });
}

function keep(token: string, course: Course, divided: Divided): Answer {
  dividedFor(token).set(course.id, divided);
  course.updatedAt = new Date().toISOString();
  return { status: 200, body: readModules(token, course, false) };
}

/** Another admin adds a module behind the page's back. */
export function addModuleBehind(token: string, course: Course, title: string): void {
  const { revision, modules } = readModules(token, course, false);
  const added = { id: randomUUID(), title, items: [] };
  keep(token, course, { revision: revision + 1, modules: [...modules, added] });
}

/** Whether a package can go to a place: the refusal when not, else null. */
export function placeRefusal(
  token: string,
  course: Course,
  place: Place,
  kind: string,
): 'not_found' | 'conflict' | null {
  const modules = dividedFor(token).get(course.id)?.modules ?? [];
  if (place.kind === 'modules') {
    return modules.some(({ id }) => id === place.id) ? null : 'not_found';
  }
  const item = itemsOf(modules).find(({ id }) => id === place.id);
  if (!item) {
    return 'not_found';
  }
  return item.started && item.content.kind !== kind ? 'conflict' : null;
}

/** Puts an uploaded package in its place, and says which item plays it. */
export function putPackage(
  token: string,
  course: Course,
  place: Place,
  uploaded: { content: Uploaded; title: string },
): { itemId: string; course: CourseModules } {
  const { revision, modules } = readModules(token, course, false);
  const { content, title } = uploaded;
  const added: CourseItem = { id: randomUUID(), title, description: null, content, started: false };
  let itemId = place.id;
  if (place.kind === 'modules') {
    modules.find(({ id }) => id === place.id)?.items.push(added);
    itemId = added.id;
  } else {
    Object.assign(itemsOf(modules).find(({ id }) => id === place.id) ?? {}, { content });
  }
  keep(token, course, { revision: revision + 1, modules });
  return { itemId, course: readModules(token, course, false) };
}
