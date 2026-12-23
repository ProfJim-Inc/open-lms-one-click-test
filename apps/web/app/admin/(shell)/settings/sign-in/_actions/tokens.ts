import 'server-only';
import { NewScimTokenBody } from '@open-lms/contracts';
import { z } from 'zod';
import { createScimToken, revokeScimToken } from '../../../../../_api/scim-tokens';
import { changed, FAILED, reasonOf, type Refused } from './outcome';

export type CreateResult =
  /** `token` is the secret. It is in this answer and nowhere else, ever again. */
  { kind: 'created'; id: string; token: string } | { kind: 'invalid' } | Refused;
export type RevokeResult = { kind: 'revoked' } | Refused;

const INVALID = { kind: 'invalid' } as const;
const Asked = z.object({ label: z.string() });
const TokenParams = z.object({ id: z.guid() });

// A name is optional: one that was left empty is not sent.
function bodyOf(input: unknown): NewScimTokenBody | null {
  const asked = Asked.safeParse(input);
  if (!asked.success) {
    return null;
  }
  const label = asked.data.label.trim();
  const body = NewScimTokenBody.safeParse(label === '' ? {} : { label });
  return body.success ? body.data : null;
}

/** Makes a token for a directory. Its secret goes to the browser once and is not kept or logged. */
export async function createToken(input: unknown): Promise<CreateResult> {
  const body = bodyOf(input);
  if (body === null) {
    return INVALID;
  }
  const answer = await createScimToken(body);
  if (!answer.ok) {
    return answer.kind === 'invalid' ? INVALID : reasonOf(answer, 'failed');
  }
  changed('sync token made', answer.data.id);
  return { kind: 'created', id: answer.data.id, token: answer.data.token };
}

/** Revokes a token: the directory that uses it is refused from its next request. */
export async function revokeToken(id: unknown): Promise<RevokeResult> {
  const params = TokenParams.safeParse({ id });
  if (!params.success) {
    return FAILED;
  }
  const answer = await revokeScimToken(params.data.id);
  if (!answer.ok) {
    return reasonOf(answer, 'failed');
  }
  changed('sync token revoked', params.data.id);
  return { kind: 'revoked' };
}
