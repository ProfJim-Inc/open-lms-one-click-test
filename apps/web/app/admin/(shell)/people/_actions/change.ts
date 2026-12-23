import 'server-only';
import {
  NewPersonBody,
  PersonChangesBody,
  PersonParams,
  Role,
  type Person,
  type PersonRoleGiven,
  type SignInCode,
} from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ApiFailure, ApiResult } from '../../../../_api/admin-call';
import { loadMe } from '../../../../_api/me';
import {
  createPerson,
  fetchPerson,
  setPersonActive,
  setPersonRole,
  updatePerson,
} from '../../../../_api/people';
import { PEOPLE_PATH } from '../_list/list-state';
import { FIELDS, type Field } from './fields';
import { whyConflict, whyForbidden, type PersonAction, type Reason } from '../_person/rules';

export type ChangeResult =
  /** `signInCode` after giving a role that needs a one-time code, when the API could see to it. */
  | { kind: 'done'; person: Person; signInCode?: SignInCode }
  /** The API said no. `person` is them as they are now, or null when that could not be read. */
  | { kind: 'refused'; reason: Reason; person: Person | null }
  | { kind: 'invalid'; fields: Field[] }
  | { kind: 'gone' }
  /** No answer came, so the change may or may not have been saved. */
  | { kind: 'unreachable' }
  | { kind: 'signed_out' }
  | { kind: 'failed'; requestId: string | null };

export type AddResult =
  | { kind: 'added'; id: string }
  | { kind: 'invalid'; fields: Field[] }
  | { kind: 'email_taken' }
  | { kind: 'refused' }
  | { kind: 'unreachable' }
  | { kind: 'signed_out' }
  | { kind: 'failed'; requestId: string | null };

const FAILED = { kind: 'failed', requestId: null } as const;
const SIGNED_OUT = { kind: 'signed_out' } as const;
const BODY_PREFIX = 'body.';
// The states of `/me` that the shell answers with a page of its own.
const NO_SESSION: ReadonlySet<string> = new Set([
  'signed_out',
  'not_registered',
  'email_not_verified',
  'deactivated',
]);

// A server action can be called with anything, so what arrives is read like any other input.
const Action = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('edit'), changes: z.unknown() }),
  z.strictObject({ kind: z.literal('deactivate') }),
  z.strictObject({ kind: z.literal('reactivate') }),
  z.strictObject({ kind: z.literal('give_role'), role: Role }),
  z.strictObject({ kind: z.literal('remove_role'), role: Role }),
]);

const isField = (name: string): name is Field => (FIELDS as readonly string[]).includes(name);

/** The fields a refused input names, or null when any of it cannot be put on a field. */
function placed(names: readonly string[]): Field[] | null {
  const allKnown = names.length > 0 && names.every(isField);
  return allKnown ? FIELDS.filter((field) => names.includes(field)) : null;
}

const invalid = (
  names: readonly string[],
): { kind: 'invalid'; fields: Field[] } | typeof FAILED => {
  const fields = placed(names);
  return fields ? { kind: 'invalid', fields } : FAILED;
};
const issueNames = (error: z.ZodError): string[] =>
  error.issues.map((issue) => issue.path.join('.'));
const apiNames = (paths: readonly string[]): string[] =>
  paths.map((path) => (path.startsWith(BODY_PREFIX) ? path.slice(BODY_PREFIX.length) : path));

function readAction(raw: z.infer<typeof Action>): PersonAction | ChangeResult {
  if (raw.kind !== 'edit') {
    return raw;
  }
  const changes = PersonChangesBody.safeParse(raw.changes);
  return changes.success
    ? { kind: 'edit', changes: changes.data }
    : invalid(issueNames(changes.error));
}

const isAction = (read: PersonAction | ChangeResult): read is PersonAction =>
  read.kind !== 'invalid' && read.kind !== 'failed';

function send(id: string, action: PersonAction): Promise<ApiResult<Person | PersonRoleGiven>> {
  switch (action.kind) {
    case 'edit':
      return updatePerson(id, action.changes);
    case 'deactivate':
      return setPersonActive(id, false);
    case 'reactivate':
      return setPersonActive(id, true);
    default:
      return setPersonRole(id, action.role, action.kind === 'give_role');
  }
}

async function refusal(
  id: string,
  action: PersonAction,
  kind: 'forbidden' | 'conflict',
): Promise<ChangeResult> {
  const [me, fresh] = await Promise.all([loadMe(), fetchPerson(id)]);
  if (NO_SESSION.has(me.kind)) {
    return SIGNED_OUT;
  }
  if (!fresh.ok) {
    const reason = kind === 'conflict' ? 'conflict' : 'not_allowed';
    return fresh.kind === 'not_found'
      ? { kind: 'gone' }
      : { kind: 'refused', reason, person: null };
  }
  const person = fresh.data;
  if (kind === 'conflict') {
    return { kind: 'refused', reason: whyConflict(action, person), person };
  }
  const reason = me.kind === 'ok' ? whyForbidden(action, me.me, person) : 'not_allowed';
  return { kind: 'refused', reason, person };
}

/** What every answer but "done", "no" and "no such person" becomes, for a change or an add. */
function otherFailure(
  failure: Exclude<ApiFailure, { kind: 'forbidden' | 'conflict' | 'not_found' }>,
): Exclude<AddResult, { kind: 'added' | 'email_taken' | 'refused' }> {
  switch (failure.kind) {
    case 'invalid':
      return invalid(apiNames(failure.paths));
    case 'unavailable':
      // The API turns a caller away before doing anything when it cannot check who they are.
      return failure.reason === 'auth' ? FAILED : { kind: 'unreachable' };
    case 'unreadable':
      return { kind: 'unreachable' };
    case 'error':
      return { kind: 'failed', requestId: failure.requestId };
    // Only a search is ever stopped for this, so a change never hears it.
    case 'too_broad':
      return FAILED;
    default:
      return SIGNED_OUT;
  }
}

// The browser keeps pages it has shown; this makes it ask again for the list and the person.
const forgetShownPeople = (): void => revalidatePath(PEOPLE_PATH, 'layout');

async function outcomeOf(
  id: string,
  action: PersonAction,
  answer: ApiResult<Person | PersonRoleGiven>,
): Promise<ChangeResult> {
  if (answer.ok) {
    const { signInCode, ...person }: PersonRoleGiven = answer.data;
    return { kind: 'done', person, ...(signInCode ? { signInCode } : {}) };
  }
  if (answer.kind === 'not_found') {
    return { kind: 'gone' };
  }
  if (answer.kind === 'forbidden' || answer.kind === 'conflict') {
    return refusal(id, action, answer.kind);
  }
  return otherFailure(answer);
}

const SHOWS_FRESH_STATE: ReadonlySet<ChangeResult['kind']> = new Set(['done', 'refused', 'gone']);

/** One change to one person. Every answer of the API, or none, comes back as a plain result. */
export async function changePerson(id: unknown, action: unknown): Promise<ChangeResult> {
  const params = PersonParams.safeParse({ id });
  const raw = Action.safeParse(action);
  if (!params.success || !raw.success) {
    return FAILED;
  }
  const read = readAction(raw.data);
  if (!isAction(read)) {
    return read;
  }
  const result = await outcomeOf(params.data.id, read, await send(params.data.id, read));
  if (SHOWS_FRESH_STATE.has(result.kind)) {
    forgetShownPeople();
  }
  return result;
}

function addFailure(failure: ApiFailure): AddResult {
  switch (failure.kind) {
    case 'conflict':
      return { kind: 'email_taken' };
    case 'forbidden':
      return { kind: 'refused' };
    case 'not_found':
      return FAILED;
    default:
      return otherFailure(failure);
  }
}

/**
 * Adds a person and names them. The browser then goes to them: a redirect from here would reach
 * the page as a thrown error, which reads the same as a call that never left.
 */
export async function addPerson(input: unknown): Promise<AddResult> {
  const body = NewPersonBody.safeParse(input);
  if (!body.success) {
    return invalid(issueNames(body.error));
  }
  const answer = await createPerson(body.data);
  if (!answer.ok) {
    return addFailure(answer);
  }
  forgetShownPeople();
  return { kind: 'added', id: answer.data.id };
}
