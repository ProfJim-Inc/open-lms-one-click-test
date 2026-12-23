import 'server-only';
import { OrgUnitKind, OrgUnitName, type OrgUnit } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ApiFailure, ApiResult } from '../../../../_api/admin-call';
import { createUnit, deleteUnit, fetchUnit, updateUnit } from '../../../../_api/org-units';
import { ORGANISATION_PATH, whyConflict, type Refusal, type UnitAction } from './rules';

export type UnitChangeResult =
  /** `unit` is the unit after the change, or null after a delete. */
  | { kind: 'done'; unit: OrgUnit | null }
  | { kind: 'refused'; refusal: Refusal }
  /** The name is one the API refuses. */
  | { kind: 'invalid' }
  | { kind: 'gone' }
  /** No clear answer came, so the change may or may not have been made. */
  | { kind: 'unreachable' }
  | { kind: 'signed_out' }
  | { kind: 'failed'; requestId: string | null };

const FAILED = { kind: 'failed', requestId: null } as const;
const Id = z.guid();
const Parent = Id.nullable();

// A server action can be called with anything, so what arrives is read like any other input.
const Action = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('create'),
    name: z.string(),
    unitKind: OrgUnitKind,
    parentId: Parent,
  }),
  z.strictObject({ kind: z.literal('rename'), id: Id, name: z.string() }),
  z.strictObject({ kind: z.literal('move'), id: Id, parentId: Parent }),
  z.strictObject({ kind: z.literal('delete'), id: Id }),
]);

type Read = { ok: true; action: UnitAction } | { ok: false; result: UnitChangeResult };

function readAction(input: unknown): Read {
  const parsed = Action.safeParse(input);
  if (!parsed.success) {
    return { ok: false, result: FAILED };
  }
  const action = parsed.data;
  if (action.kind !== 'create' && action.kind !== 'rename') {
    return { ok: true, action };
  }
  const name = OrgUnitName.safeParse(action.name);
  return name.success
    ? { ok: true, action: { ...action, name: name.data } }
    : { ok: false, result: { kind: 'invalid' } };
}

function send(action: UnitAction): Promise<ApiResult<OrgUnit | null>> {
  switch (action.kind) {
    case 'create':
      return createUnit({ name: action.name, kind: action.unitKind, parentId: action.parentId });
    case 'rename':
      return updateUnit(action.id, { name: action.name });
    case 'move':
      return updateUnit(action.id, { parentId: action.parentId });
    default:
      return deleteUnit(action.id);
  }
}

const idOf = (action: UnitAction): string | null => (action.kind === 'create' ? null : action.id);
const parentOf = (action: UnitAction): string | null =>
  action.kind === 'create' || action.kind === 'move' ? action.parentId : null;

interface Seen {
  /** Null when there is no unit to read, or it could not be read. */
  unit: OrgUnit | null;
  /** True only when the API says there is no such unit. */
  gone: boolean;
}

async function now(id: string | null): Promise<Seen> {
  if (id === null) {
    return { unit: null, gone: false };
  }
  const read = await fetchUnit(id);
  return read.ok
    ? { unit: read.data, gone: false }
    : { unit: null, gone: read.kind === 'not_found' };
}

async function notFound(action: UnitAction): Promise<UnitChangeResult> {
  if (parentOf(action) === null) {
    return { kind: 'gone' };
  }
  // Either the unit or its new parent is missing, and only reading the unit tells which.
  const id = idOf(action);
  const { unit, gone } = await now(id);
  if (gone) {
    return { kind: 'gone' };
  }
  return id !== null && unit === null
    ? FAILED
    : { kind: 'refused', refusal: { reason: 'parent_gone' } };
}

async function conflict(action: UnitAction, paths: readonly string[]): Promise<UnitChangeResult> {
  const [own, target] = await Promise.all([now(idOf(action)), now(parentOf(action))]);
  return own.gone
    ? { kind: 'gone' }
    : { kind: 'refused', refusal: whyConflict(action, paths, own.unit, target.unit) };
}

function otherFailure(failure: ApiFailure): UnitChangeResult {
  switch (failure.kind) {
    case 'invalid':
      return failure.paths.every((path) => path === 'body.name') && failure.paths.length > 0
        ? { kind: 'invalid' }
        : FAILED;
    case 'unavailable':
      // The API turns a caller away before doing anything when it cannot check who they are.
      return failure.reason === 'auth' ? FAILED : { kind: 'unreachable' };
    case 'unreadable':
      return { kind: 'unreachable' };
    case 'error':
      return { kind: 'failed', requestId: failure.requestId };
    default:
      return { kind: 'signed_out' };
  }
}

function outcomeOf(
  action: UnitAction,
  answer: ApiResult<OrgUnit | null>,
): Promise<UnitChangeResult> | UnitChangeResult {
  if (answer.ok) {
    return { kind: 'done', unit: answer.data };
  }
  switch (answer.kind) {
    case 'not_found':
      return notFound(action);
    case 'conflict':
      return conflict(action, answer.paths ?? []);
    case 'forbidden':
      return { kind: 'refused', refusal: { reason: 'permission_lost' } };
    default:
      return otherFailure(answer);
  }
}

const SHOWS_FRESH_STATE: ReadonlySet<UnitChangeResult['kind']> = new Set([
  'done',
  'refused',
  'gone',
]);

/** One change to the tree. Every answer of the API, or none, comes back as a plain result. */
export async function changeUnit(input: unknown): Promise<UnitChangeResult> {
  const read = readAction(input);
  if (!read.ok) {
    return read.result;
  }
  const result = await outcomeOf(read.action, await send(read.action));
  if (SHOWS_FRESH_STATE.has(result.kind)) {
    // The browser keeps pages it has shown; this makes it ask again for the unit.
    revalidatePath(ORGANISATION_PATH, 'layout');
  }
  return result;
}
