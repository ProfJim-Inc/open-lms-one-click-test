import {
  CreateCourseBody,
  DEFAULT_WATCHED_PERCENT,
  type LinkCompletionRule,
} from '@open-lms/contracts';
import type { Course } from '../../../../_api/course-shape';
import { FIELD_ERRORS, type Field } from './form-copy';
import { lengthOf, WHOLE } from './length';

export type { Field };

/** The kinds of course this form can make. */
export const FORM_KINDS = ['link', 'video'] as const;
export type FormKind = (typeof FORM_KINDS)[number];

/** What the form holds, as typed. Numbers stay text until the form is sent. */
export interface FormValues {
  title: string;
  description: string;
  category: string;
  url: string;
  /** What the form can make. Anything else a course opens is left alone. */
  kind: FormKind;
  completionRule: LinkCompletionRule;
  minutes: string;
  seconds: string;
  percent: string;
}

export type FieldErrors = Partial<Record<Field, string>>;
export type FormCheck = { ok: true; body: CreateCourseBody } | { ok: false; errors: FieldErrors };

export const EMPTY_FORM: FormValues = {
  title: '',
  description: '',
  category: '',
  url: '',
  kind: 'link',
  completionRule: 'on_confirm',
  minutes: '',
  seconds: '',
  percent: String(DEFAULT_WATCHED_PERCENT),
};

function contentOf(values: FormValues, seconds: number | null, keepsFile: boolean): unknown {
  const url = values.url.trim();
  if (values.kind === 'link') {
    return { kind: 'link', url, completionRule: values.completionRule };
  }
  const percent = values.percent.trim();
  const completionPercent = WHOLE.test(percent) ? Number(percent) : percent;
  // No address means the uploaded file stays, and its length was read from the file.
  return url === '' && keepsFile
    ? { kind: 'video', completionPercent }
    : { kind: 'video', url, durationSeconds: seconds, completionPercent };
}

// Zod names the place an issue is in; the form names its fields.
function fieldOf(path: readonly PropertyKey[]): Field {
  const [top, inner] = path;
  if (top === 'title' || top === 'description' || top === 'category') {
    return top;
  }
  if (inner === 'durationSeconds') {
    return 'length';
  }
  return inner === 'completionPercent' ? 'percent' : 'url';
}

function firstPerField(paths: readonly (readonly PropertyKey[])[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const path of paths) {
    const field = fieldOf(path);
    errors[field] ??= FIELD_ERRORS[field];
  }
  return errors;
}

/** A length that is wrong, or missing where it is needed, with the other fields checked too. */
function lengthRefused(values: FormValues, needsLength: boolean): FormCheck | null {
  if (values.kind !== 'video') {
    return null;
  }
  const length = lengthOf(values.minutes, values.seconds);
  if (length.ok && (length.seconds !== null || !needsLength)) {
    return null;
  }
  const rest = checkForm({ ...values, minutes: '', seconds: '' });
  const error = length.ok ? FIELD_ERRORS.lengthNeeded : FIELD_ERRORS.length;
  return { ok: false, errors: { ...(rest.ok ? {} : rest.errors), length: error } };
}

const secondsOf = (values: FormValues): number | null => {
  const length = lengthOf(values.minutes, values.seconds);
  return length.ok ? length.seconds : null;
};

export interface FormRules {
  /** A published video must keep its length. */
  needsLength?: boolean;
  contentOptional?: boolean;
  /** The course opens something the form cannot make: a package, a coach. It is left alone. */
  contentFixed?: boolean;
  /** The course has an uploaded video, which stays while no address is given. */
  keepsFile?: boolean;
}

/** What the form of a saved course asks for. */
export const rulesOf = ({ published, content, moduleCounts }: Course): FormRules => ({
  needsLength: published,
  contentOptional: content === null,
  // What a course of modules opens is in its items.
  contentFixed:
    moduleCounts !== undefined ||
    (content !== null && content.kind !== 'link' && content.kind !== 'video'),
  keepsFile: content?.kind === 'video' && content.file !== null,
});

/** Whether anything in the form is not as it was. */
export const hasChanges = (was: FormValues, now: FormValues): boolean =>
  Object.entries(was).some(([field, value]) => now[field as keyof FormValues] !== value);

/** Whether the form, as it is now, leaves the course's uploaded file in place. */
export const isKeepingFile = (values: FormValues, { keepsFile = false }: FormRules): boolean =>
  keepsFile && values.kind === 'video' && values.url.trim() === '';

const CONTENT = ['url', 'kind', 'completionRule', 'minutes', 'seconds', 'percent'] as const;

/** Content nobody touched is not sent, so a package added meanwhile is not replaced by it. */
export const rulesToSave = (rules: FormRules, was: FormValues, now: FormValues): FormRules =>
  CONTENT.every((field) => was[field] === now[field]) ? { ...rules, contentFixed: true } : rules;

const nameNeeded = (title: string): FieldErrors =>
  title.trim() === '' ? { title: FIELD_ERRORS.titleNeeded } : {};

function checkBody(values: FormValues, content: unknown): FormCheck {
  const description = values.description.trim();
  const parsed = CreateCourseBody.safeParse({
    title: values.title,
    description: description === '' ? null : description,
    category: values.category.trim() || null,
    content,
  });
  if (parsed.success) {
    return { ok: true, body: parsed.data };
  }
  const errors = firstPerField(parsed.error.issues.map((issue) => issue.path));
  return { ok: false, errors: { ...errors, ...nameNeeded(values.title) } };
}

/**
 * The form as the API's create body, checked by the API's own shape. A course that has no
 * content yet may be saved without an address, so its title can be put right on its own. An
 * uploaded package is never part of the form: sending any content would replace it.
 */
export function checkForm(values: FormValues, rules: FormRules = {}): FormCheck {
  if (rules.contentFixed || (rules.contentOptional && values.url.trim() === '')) {
    return checkBody(values, undefined);
  }
  if (isKeepingFile(values, rules)) {
    return checkBody(values, contentOf(values, null, true));
  }
  const refused = lengthRefused(values, rules.needsLength ?? false);
  if (refused) {
    return refused;
  }
  const seconds = values.kind === 'video' ? secondsOf(values) : null;
  return checkBody(values, contentOf(values, seconds, false));
}

/** The API refused fields by path, as `body.content.url`: the same errors, on the form's fields. */
export const errorsOfPaths = (paths: readonly string[]): FieldErrors =>
  firstPerField(paths.map((path) => path.split('.').slice(1)));

/** A length as it is typed. No length yet: both left empty. */
const typedLength = (total: number | null): Pick<FormValues, 'minutes' | 'seconds'> =>
  total === null
    ? { minutes: '', seconds: '' }
    : { minutes: String(Math.floor(total / 60)), seconds: String(total % 60) };

/** Something with a name that opens something: a course, or an item of one. */
type Named = Pick<Course, 'title' | 'description' | 'content'> & Partial<Pick<Course, 'category'>>;

/** What is saved as the form shows it, to change it. One with no address starts as a link. */
export function valuesOf({ title, description, category, content }: Named): FormValues {
  const base = {
    ...EMPTY_FORM,
    title,
    description: description ?? '',
    category: category ?? '',
  };
  if (content?.kind === 'link') {
    return { ...base, url: content.url, kind: 'link', completionRule: content.completionRule };
  }
  if (content?.kind !== 'video') {
    return base;
  }
  return {
    ...base,
    url: content.url ?? '',
    kind: 'video',
    // A file's length belongs to the file: an address given instead starts without one.
    ...typedLength(content.file ? null : content.durationSeconds),
    percent: String(content.completionPercent),
  };
}
