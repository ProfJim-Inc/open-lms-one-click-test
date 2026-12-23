import {
  AddLibraryItemBody,
  LibraryContent,
  type LibraryContentInput,
  LibraryItem,
  LibraryItemParams,
  LIBRARY_KINDS_FOR_COURSES,
  type LibraryKind,
  LibraryList,
  LibraryListQuery,
  UpdateLibraryItemBody,
} from '@open-lms/contracts';
import {
  addLibraryItem,
  type Database,
  type LibraryContentValues,
  type LibraryItemRecord,
  listLibraryItems,
  setLibraryItemArchived,
  updateLibraryItem,
} from '@open-lms/db';
import { decodeCursor, encodeCursor } from '../cursor.js';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { EnrolmentListKey, iso, isoOrNull, toContent, toContentValues } from './course-shapes.js';

const ACCESS = 'courses.manage';
const LIBRARY = '/library-items';
const ONE = `${LIBRARY}/:libraryItemId`;

function toValues(content: LibraryContentInput): LibraryContentValues {
  const { kind, url: contentUrl } = content;
  if (kind === 'coach' || kind === 'roleplay') {
    return { kind, contentUrl, completionRule: 'on_result', launchTargetId: content.targetId };
  }
  return { ...toContentValues(content), kind, contentUrl };
}

const toLibraryItem = (item: LibraryItemRecord): LibraryItem => ({
  id: item.id,
  title: item.title,
  description: item.description,
  content: LibraryContent.parse(toContent(item)),
  thumbnailUrl: item.thumbnailUrl,
  usedInCourses: item.usedInCourses,
  archivedAt: isoOrNull(item.archivedAt),
  createdAt: iso(item.createdAt),
  updatedAt: iso(item.updatedAt),
});

function kindsAsked(kind: LibraryKind | undefined, forCourse: boolean): LibraryKind[] | undefined {
  const offered = forCourse ? [...LIBRARY_KINDS_FOR_COURSES] : undefined;
  return kind ? (offered ?? [kind]).filter((one) => one === kind) : offered;
}

function found(item: LibraryItemRecord | undefined): LibraryItem {
  if (!item) {
    throw new ApiError('not_found', 'There is no such library item');
  }
  return toLibraryItem(item);
}

function registerListAndAdd(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: LIBRARY,
    access: ACCESS,
    query: LibraryListQuery,
    response: LibraryList,
    handler: async ({ principal, query }) => {
      const { cursor, kind, forCourse, ...filter } = query;
      const page = await listLibraryItems(db(), {
        ...filter,
        kinds: kindsAsked(kind, forCourse),
        organisationId: principal.organisationId,
        after: decodeCursor(EnrolmentListKey, cursor),
      });
      return {
        items: page.items.map(toLibraryItem),
        nextCursor: encodeCursor(page.next),
        total: page.total,
      };
    },
  });

  api.route({
    method: 'post',
    path: LIBRARY,
    access: ACCESS,
    body: AddLibraryItemBody,
    response: LibraryItem,
    status: 201,
    handler: async ({ principal, body, requestId }) => {
      const { content, description, ...rest } = body;
      const item = await addLibraryItem(db(), actorOf(principal, requestId), {
        ...rest,
        description: description || null,
        content: toValues(content),
      });
      return toLibraryItem(item);
    },
  });
}

function registerChange(api: Api, db: () => Database): void {
  /** Changes the library alone. Courses that have the item keep the copy they took. */
  api.route({
    method: 'patch',
    path: ONE,
    access: ACCESS,
    params: LibraryItemParams,
    body: UpdateLibraryItemBody,
    response: LibraryItem,
    errors: ['not_found'],
    handler: async ({ principal, params, body, requestId }) => {
      const { content, description, ...rest } = body;
      return found(
        await updateLibraryItem(db(), actorOf(principal, requestId), params.libraryItemId, {
          ...rest,
          ...(description === undefined ? {} : { description: description || null }),
          ...(content === undefined ? {} : { content: toValues(content) }),
        }),
      );
    },
  });

  for (const [action, archived] of [
    ['archive', true],
    ['restore', false],
  ] as const) {
    /** An archived item is no longer offered; courses that have it are not changed. */
    api.route({
      method: 'post',
      path: `${ONE}/${action}`,
      access: ACCESS,
      params: LibraryItemParams,
      response: LibraryItem,
      errors: ['not_found'],
      handler: async ({ principal, params, requestId }) => {
        const actor = actorOf(principal, requestId);
        return found(await setLibraryItemArchived(db(), actor, params.libraryItemId, archived));
      },
    });
  }
}

/** What authors can add to any course: links, videos, coaches and roleplays. */
export function registerLibraryRoutes(api: Api, db: () => Database): void {
  registerListAndAdd(api, db);
  registerChange(api, db);
}
