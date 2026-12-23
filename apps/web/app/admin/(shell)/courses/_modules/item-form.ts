import {
  MAX_ITEM_DESCRIPTION_LENGTH,
  MAX_TITLE_LENGTH,
  type CreateCourseBody,
} from '@open-lms/contracts';
import {
  checkForm,
  EMPTY_FORM,
  valuesOf,
  type FieldErrors,
  type FormCheck,
  type FormValues,
} from '../_form/course-form';
import type { ShownContent } from '../../../../_api/course-shape';
import { changedTo, oneLine, type DraftItem } from './draft';
import { ITEM_ERRORS } from './editor-copy';

export type ItemCheck = { ok: true; item: DraftItem } | { ok: false; errors: FieldErrors };

/** An address as people know it: without its scheme. */
export const addressName = (url: string): string =>
  url
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');

export const itemValues = (item: DraftItem | null): FormValues =>
  item ? valuesOf(item) : EMPTY_FORM;

/** Whether the form can change what the item opens. A package or a file changes by an upload. */
export const hasAddress = ({ content }: DraftItem): boolean =>
  content.kind === 'link' || (content.kind === 'video' && content.url !== null);

/** Its title, or its address where none is given and it has one. */
function titleOf({ title, url }: FormValues, isFixed: boolean): string {
  const typed = oneLine(title);
  if (typed || isFixed) {
    return typed;
  }
  // Without an address there is no title either, and only the address is to be asked for.
  return addressName(url).slice(0, MAX_TITLE_LENGTH) || '-';
}

/** What is wrong with it, said about an item instead of a course. */
function errorsOf(checked: FormCheck, description: string): FieldErrors {
  const found = checked.ok ? {} : checked.errors;
  return {
    ...found,
    ...(found.title ? { title: ITEM_ERRORS.title } : {}),
    ...(description.length > MAX_ITEM_DESCRIPTION_LENGTH
      ? { description: ITEM_ERRORS.description }
      : {}),
  };
}

/** What the form asks for: a page or a video. Nothing where that is not part of it. */
function typedIn({ content }: CreateCourseBody): ShownContent | undefined {
  if (content?.kind === 'video') {
    return { ...content, url: content.url ?? null, file: null };
  }
  return content?.kind === 'link' ? content : undefined;
}

/** An item as typed: a new one, or what an item becomes. */
export function checkItem(values: FormValues, was: DraftItem | null, key: string): ItemCheck {
  const isFixed = was !== null && !hasAddress(was);
  const description = oneLine(values.description);
  const title = titleOf(values, isFixed);
  const course = { ...values, title, description: '', category: '' };
  const checked = checkForm(course, { contentFixed: isFixed });
  const errors = errorsOf(checked, description);
  const content = checked.ok ? (typedIn(checked.body) ?? was?.content) : null;
  if (!content || errors.description) {
    return { ok: false, errors };
  }
  const typed = { title, description: description || null, content };
  return {
    ok: true,
    item: was ? changedTo(was, typed) : { key, id: null, started: false, ...typed },
  };
}
