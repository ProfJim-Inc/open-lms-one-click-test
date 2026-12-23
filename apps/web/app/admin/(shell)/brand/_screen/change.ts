import 'server-only';
import { BrandLook, PictureBody, type Brand } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import type { ApiFailure, ApiResult } from '../../../../_api/admin-call';
import {
  removePicture,
  saveLook,
  savePicture,
  viewOf,
  type BrandView,
  type PictureKind,
} from '../../../../_api/brand';

export type ChangeFailure =
  | 'invalid'
  | 'refused'
  | 'signed_out'
  | 'failed'
  /** No answer that can be read came, so it may or may not have been saved. */
  | 'unreachable';

export type BrandResult =
  /** `brand` is how the organisation looks now. */
  { kind: 'done'; brand: BrandView } | { kind: ChangeFailure };

const WHY: Readonly<Record<ApiFailure['kind'], ChangeFailure>> = {
  signed_out: 'signed_out',
  account: 'signed_out',
  forbidden: 'refused',
  invalid: 'invalid',
  unavailable: 'unreachable',
  unreadable: 'unreachable',
  not_found: 'failed',
  conflict: 'failed',
  too_broad: 'failed',
  error: 'failed',
};
const INVALID: BrandResult = { kind: 'invalid' };

/** Why a change was not saved, in the words this page and the coach's have for it. */
export function failureKindOf(answer: ApiFailure): ChangeFailure {
  // The API turns a caller away before doing anything when it cannot check who they are.
  const nothingDone = answer.kind === 'unavailable' && answer.reason === 'auth';
  return nothingDone ? 'failed' : WHY[answer.kind];
}

function outcomeOf(answer: ApiResult<Brand>): BrandResult {
  if (!answer.ok) {
    return { kind: failureKindOf(answer) };
  }
  // Every page the browser keeps was drawn in the old look.
  revalidatePath('/', 'layout');
  return { kind: 'done', brand: viewOf(answer.data) };
}

const isKind = (kind: unknown): kind is PictureKind => kind === 'logo' || kind === 'background';

// The inputs are read as untrusted, like any server action's.

export async function changeLook(input: unknown): Promise<BrandResult> {
  const look = BrandLook.safeParse(input);
  return look.success ? outcomeOf(await saveLook(look.data)) : INVALID;
}

/** Sets a picture; null goes back to having none. */
export async function changePicture(kind: unknown, input: unknown): Promise<BrandResult> {
  if (!isKind(kind)) {
    return INVALID;
  }
  if (input === null) {
    return outcomeOf(await removePicture(kind));
  }
  const body = PictureBody.safeParse(input);
  return body.success ? outcomeOf(await savePicture(kind, body.data)) : INVALID;
}
