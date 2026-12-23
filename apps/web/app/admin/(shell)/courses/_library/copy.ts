import type { LibraryKind } from '@open-lms/contracts';
import type { ShownLibraryKind } from './load';

const KIND_LABEL: Readonly<Record<LibraryKind, string>> = {
  link: 'Web page',
  video: 'Video',
  coach: 'Coach',
  roleplay: 'Roleplay',
};

/** A type newer than this page is only told apart from the ones it knows. */
export const libraryKindLabel = (kind: ShownLibraryKind): string =>
  kind === 'other' ? 'Another type' : KIND_LABEL[kind];

export const KIND_CHOICES = (Object.keys(KIND_LABEL) as LibraryKind[]).map((value) => ({
  value,
  label: KIND_LABEL[value],
}));

export const LIBRARY_COPY = {
  title: 'Library',
  intro: 'Web pages and videos here can go in any course. Coaches and roleplays cannot yet.',
  add: 'Add to library',
  search: 'Search the library',
  type: 'Type',
  anyType: 'All types',
  list: 'Library',
  region: 'Library items',
  pages: 'Pages of the library',
  /** What the list holds, in the words for why it could not be loaded. */
  rows: 'library items',
  emptyTitle: 'Nothing in the library yet',
  emptyBody: 'Add a web page or a video, and it can go in any course.',
  noMatchTitle: 'Nothing matches that search',
  noMatchBody: 'Try another word or type, or add it to the library.',
  pastEndTitle: 'No more items',
  pastEndBody: 'This page is past the end of the library.',
  firstPage: 'Go to the first page',
  clear: 'Clear search and filters',
  recovered: 'That page link no longer works, so this is the first page.',
  refusedSearch:
    'That search could not be run, so everything is shown. A search can be up to 100 characters.',
  loading: 'Loading the library.',
} as const;

export const showAllText = (total: number): string => `Show all ${total}`;
export const itemsText = (count: number): string => (count === 1 ? '1 item' : `${count} items`);
export const addedText = (title: string): string => `${title} is in the library.`;

/** The fields of the form, in the order they are shown. */
export const ITEM_FIELDS = ['url', 'targetId', 'length', 'title', 'description'] as const;
export type ItemField = (typeof ITEM_FIELDS)[number];

export const ITEM_COPY = {
  title: 'Add an item',
  type: 'Type',
  url: 'Link',
  urlExample: 'https://',
  name: 'Title',
  nameHint: 'What learners will see',
  description: 'Description',
  descriptionHint: 'One or two lines, optional',
  targetId: 'ID',
  length: 'Length',
  lengthHint: 'Optional here. A course needs it before the video is published.',
  minutes: 'Minutes',
  seconds: 'Seconds',
  add: 'Add to library',
  adding: 'Adding…',
} as const;

export const URL_HINT: Readonly<Record<LibraryKind, string>> = {
  link: 'The page or PDF people open.',
  video: 'The video file people watch in the LMS.',
  coach: 'The address of the server the coach runs on.',
  roleplay: 'The address of the server the roleplay runs on.',
};

export const TARGET_HINT = 'What that server calls it. Letters, numbers, - and _ only.';

export const ITEM_ERRORS: Readonly<Record<ItemField, string>> = {
  url: 'Give a full address that starts with https:// or http://, without a name or password.',
  targetId: 'Give the ID in letters, numbers, - and _, up to 128 of them.',
  length: 'Give the length in whole minutes and seconds, up to 24 hours.',
  title: 'Give it a title of up to 200 characters, on one line.',
  description: 'Keep the description to 500 characters or fewer.',
};

export const SERVER_URL_ERROR =
  'Give the address of the server alone, starting with https:// or http://, with nothing after a ? or #.';

/** The API has no reason of its own to refuse a new item, so this should not be seen. */
export const NOT_ADDED = 'This could not be added as it is. Check it, then try again.';
