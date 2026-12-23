import { AddLibraryItemBody, type LibraryKind } from '@open-lms/contracts';
import { lengthOf } from '../_form/length';
import { ITEM_ERRORS, SERVER_URL_ERROR, type ItemField } from './copy';

/** What the form holds, as typed. Numbers stay text until the form is sent. */
export interface ItemValues {
  kind: LibraryKind;
  url: string;
  /** Only a coach or a roleplay has one. */
  targetId: string;
  minutes: string;
  seconds: string;
  title: string;
  description: string;
}

export type ItemErrors = Partial<Record<ItemField, string>>;
export type ItemCheck = { ok: true; body: AddLibraryItemBody } | { ok: false; errors: ItemErrors };

export const EMPTY_ITEM: ItemValues = {
  kind: 'link',
  url: '',
  targetId: '',
  minutes: '',
  seconds: '',
  title: '',
  description: '',
};

export const isLaunched = (kind: LibraryKind): boolean => kind === 'coach' || kind === 'roleplay';

function contentOf(values: ItemValues): unknown {
  const { kind } = values;
  const url = values.url.trim();
  if (isLaunched(kind)) {
    return { kind, url, targetId: values.targetId.trim() };
  }
  if (kind === 'link') {
    return { kind, url };
  }
  const length = lengthOf(values.minutes, values.seconds);
  return { kind, url, durationSeconds: length.ok ? length.seconds : Number.NaN };
}

// Zod names the place an issue is in; the form names its fields.
function fieldOf([top, inner]: readonly PropertyKey[]): ItemField {
  if (top === 'title' || top === 'description') {
    return top;
  }
  if (inner === 'targetId') {
    return inner;
  }
  return inner === 'durationSeconds' ? 'length' : 'url';
}

const wordsFor = (field: ItemField, kind: LibraryKind): string =>
  field === 'url' && isLaunched(kind) ? SERVER_URL_ERROR : ITEM_ERRORS[field];

const errorsAt = (paths: readonly (readonly PropertyKey[])[], kind: LibraryKind): ItemErrors =>
  Object.fromEntries(paths.map(fieldOf).map((field) => [field, wordsFor(field, kind)]));

/** The form as the API's body, checked by the API's own shape. */
export function checkItem(values: ItemValues): ItemCheck {
  const parsed = AddLibraryItemBody.safeParse({
    title: values.title,
    description: values.description.trim() || null,
    content: contentOf(values),
  });
  return parsed.success
    ? { ok: true, body: parsed.data }
    : {
        ok: false,
        errors: errorsAt(
          parsed.error.issues.map((issue) => issue.path),
          values.kind,
        ),
      };
}

/** The API refused fields by path, as `body.content.url`: the same errors, on the form's fields. */
export const errorsOfPaths = (paths: readonly string[], kind: LibraryKind): ItemErrors =>
  errorsAt(
    paths.map((path) => path.split('.').slice(1)),
    kind,
  );
