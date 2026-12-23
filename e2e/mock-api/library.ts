// The library routes of the mock API: the same paths, statuses and error codes as the real one.
// Each access token has its own copy, so tests do not see each other.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddLibraryItemBody, LibraryItem } from '@open-lms/contracts';
import { failure, type Answer } from './answers.ts';
import { LIBRARY_ITEMS, manyLinks } from './library-data.ts';
import { permissionsNow, personaFailure, readJson, send, whoCalls } from './people.ts';

/** What a test can make the library do for one token (see helpers/library-api.ts). */
export type LibraryControl =
  | { op: 'fail'; on: boolean }
  | { op: 'empty' }
  /** Puts this many links on top of what is there. */
  | { op: 'fill'; count: number }
  /** Someone else archives an item, so a course can no longer take it. */
  | { op: 'archive'; title: string };

interface State {
  items: LibraryItem[];
  broken: boolean;
}

const PATH = '/library-items';
const CONTROL_PATH = '/__library/control';
const CREATED = 201;
const DEFAULT_LIMIT = 25;
const states = new Map<string, State>();

function stateFor(token: string): State {
  const known = states.get(token);
  if (known) {
    return known;
  }
  const fresh: State = { items: [...LIBRARY_ITEMS], broken: false };
  states.set(token, fresh);
  return fresh;
}

/** One page, newest first. The cursor is the place to start from. */
function list({ items }: State, query: URLSearchParams): Answer {
  const search = query.get('search')?.toLowerCase() ?? '';
  const kind = query.get('kind');
  const forCourse = query.get('forCourse') === 'true';
  const found = items.filter(
    ({ title, content }) =>
      title.toLowerCase().includes(search) &&
      (kind === null || content.kind === kind) &&
      (!forCourse || content.kind === 'link' || content.kind === 'video'),
  );
  const start = Number(query.get('cursor') ?? 0);
  const end = start + Number(query.get('limit') ?? DEFAULT_LIMIT);
  const nextCursor = end < found.length ? String(end) : null;
  return {
    status: 200,
    body: { items: found.slice(start, end), nextCursor, total: found.length },
  };
}

/** What an item of a course copies from the library, or undefined when it is not there. */
export const libraryContent = (token: string, id: string): LibraryItem['content'] | undefined =>
  stateFor(token).items.find((item) => item.id === id)?.content;

function add({ items }: State, body: AddLibraryItemBody): Answer {
  const now = new Date().toISOString();
  const { content } = body;
  const item: LibraryItem = {
    ...body,
    content: content.kind === 'video' ? { ...content, file: null } : content,
    id: randomUUID(),
    usedInCourses: 0,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  items.unshift(item);
  return { status: CREATED, body: item };
}

async function answer(req: IncomingMessage, url: URL): Promise<Answer> {
  const caller = whoCalls(req);
  if ('status' in caller) {
    return personaFailure(caller);
  }
  const state = stateFor(caller.token);
  if (state.broken) {
    return failure('internal');
  }
  if (!permissionsNow(caller.token).includes('courses.manage')) {
    return failure('forbidden');
  }
  if (url.pathname !== PATH) {
    return failure('not_found');
  }
  return req.method === 'POST'
    ? add(state, (await readJson(req)) as AddLibraryItemBody)
    : list(state, url.searchParams);
}

type Command<Op> = Extract<LibraryControl, { op: Op }>;

const CHANGES: { [Op in LibraryControl['op']]: (state: State, command: Command<Op>) => void } = {
  fail: (state, { on }) => {
    state.broken = on;
  },
  empty: (state) => {
    state.items = [];
  },
  fill: (state, { count }) => {
    state.items = [...manyLinks(count), ...state.items];
  },
  archive: (state, { title }) => {
    state.items = state.items.filter((item) => item.title !== title);
  },
};

async function control(req: IncomingMessage, url: URL): Promise<Answer> {
  const state = stateFor(url.searchParams.get('token') ?? '');
  const command = (await readJson(req)) as LibraryControl;
  CHANGES[command.op](state, command as never);
  return { status: 200, body: { status: 'ok' } };
}

export const isLibraryPath = (pathname: string): boolean =>
  /^\/(__library|library-items)(\/|$)/.test(pathname);

/** Answers one library request, or one of a test's control requests. */
export async function answerLibrary(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  send(res, url.pathname === CONTROL_PATH ? await control(req, url) : await answer(req, url));
}
