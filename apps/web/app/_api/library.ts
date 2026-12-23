import 'server-only';
import {
  LIBRARY_KINDS,
  LibraryContent,
  LibraryItem as ApiLibraryItem,
  LibraryList,
  type AddLibraryItemBody,
} from '@open-lms/contracts';
import { z } from 'zod';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const LIBRARY = '/library-items';
const isKnown = (kind: string): boolean => LIBRARY_KINDS.some((known) => known === kind);

// An API newer than this build can have more types. One such item must not cost people the list.
const Other = z
  .object({ kind: z.string().refine((kind) => !isKnown(kind)) })
  .transform((): { kind: 'other' } => ({ kind: 'other' }));

export const LibraryItem = ApiLibraryItem.extend({ content: z.union([LibraryContent, Other]) });
export type LibraryItem = z.infer<typeof LibraryItem>;

export const LibraryPage = LibraryList.extend({ items: z.array(LibraryItem) });
export type LibraryPage = z.infer<typeof LibraryPage>;

/** One page of the library, newest first. `query` is the API's own query string. */
export const fetchLibrary = (
  query: string,
  session?: ApiSession,
): Promise<ApiResult<LibraryPage>> =>
  callAdminApi({ path: `${LIBRARY}?${query}`, shape: LibraryPage }, session);

export const addLibraryItem = (
  body: AddLibraryItemBody,
  session?: ApiSession,
): Promise<ApiResult<LibraryItem>> =>
  callAdminApi({ method: 'POST', path: LIBRARY, body, shape: LibraryItem }, session);
