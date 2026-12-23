import 'server-only';
import {
  INVITE_LIMITS,
  InvitesBody,
  PersonParams,
  type InviteResult,
  type MailOutcome,
} from '@open-lms/contracts';
import { z } from 'zod';
import * as api from '../../../../_api/invites';
import { fetchPerson } from '../../../../_api/people';
import { INVITE_FIELDS, type InviteField } from './invite-fields';
import { changed, FAILED, reasonOf, type Meanings, type Refused } from './invite-outcome';

export interface Invalid {
  kind: 'invalid';
  fields: InviteField[];
}
export interface SentInvites {
  kind: 'sent';
  results: InviteResult[];
  /** There only when the install made a sign-in account for each new person. */
  makesAccounts?: true;
}
export type SendResult = SentInvites | Invalid | Refused;
export type ResendResult =
  /** `link` is there only when no mail went out. It is in this answer and nowhere else. */
  | { kind: 'resent'; mail: MailOutcome; link: string | null; nextResendAt: string }
  /** Asked too soon after the last one. `until` is null when the time could not be read. */
  | { kind: 'wait'; until: string | null }
  | Refused;
export type CancelResult = { kind: 'cancelled' } | Refused;

const BODY = 'body.';
const SECOND = 1000;
// What the dialog sends: every field, with null for a role or a team that was not chosen.
const Asked = z.strictObject({
  emails: z.array(z.unknown()),
  role: z.unknown(),
  unitId: z.unknown(),
});
// Only a team can be missing when people are invited.
const SENDING: Meanings = { notFound: 'team_gone', conflict: 'failed' };
// The person signed in or was cancelled meanwhile, or is gone altogether.
const ONE_INVITE: Meanings = { notFound: 'gone', conflict: 'not_invited' };

const isField = (name: string): name is InviteField =>
  (INVITE_FIELDS as readonly string[]).includes(name);

/** The fields named, or a plain failure when any of it cannot be put on a field. */
function invalidOf(paths: readonly string[]): Invalid | Refused {
  const names = paths.map((path) => (path.startsWith(BODY) ? path.slice(BODY.length) : path));
  const asked = names.map((name) => name.split('.')[0] ?? '');
  const fields = INVITE_FIELDS.filter((field) => asked.includes(field));
  return fields.length > 0 && asked.every(isField) ? { kind: 'invalid', fields } : FAILED;
}

function bodyOf(input: unknown): InvitesBody | Invalid | Refused {
  const asked = Asked.safeParse(input);
  if (!asked.success) {
    return FAILED;
  }
  const { emails, role, unitId } = asked.data;
  const body = InvitesBody.safeParse({
    emails,
    ...(role === null ? {} : { role }),
    ...(unitId === null ? {} : { unitId }),
  });
  return body.success ? body.data : invalidOf(body.error.issues.map(({ path }) => String(path[0])));
}

const count = (results: readonly InviteResult[], outcome: InviteResult['outcome']): number =>
  results.filter((result) => result.outcome === outcome).length;

/** Invites every address. A link comes back only where no mail went out; none is kept or logged. */
export async function invitePeople(input: unknown): Promise<SendResult> {
  const body = bodyOf(input);
  if ('kind' in body) {
    return body;
  }
  const answer = await api.sendInvites(body);
  if (!answer.ok) {
    return answer.kind === 'invalid' ? invalidOf(answer.paths) : reasonOf(answer, SENDING);
  }
  const { results, makesAccounts } = answer.data;
  const counts = `invited ${count(results, 'invited')}, already members ${count(results, 'already_member')}, not valid ${count(results, 'invalid')}`;
  changed('invites sent', counts);
  return { kind: 'sent', results, ...(makesAccounts === true ? { makesAccounts } : {}) };
}

/** When the next send is allowed, from the invite as the API holds it now. */
async function waitUntil(id: string): Promise<string | null> {
  const person = await fetchPerson(id);
  const sentAt = person.ok ? person.data.invite?.sentAt : undefined;
  return sentAt === undefined
    ? null
    : new Date(Date.parse(sentAt) + INVITE_LIMITS.resendSeconds * SECOND).toISOString();
}

/** Makes a new link for one invited person and mails it, when mail is set up. */
export async function resendInvite(id: unknown): Promise<ResendResult> {
  const params = PersonParams.safeParse({ id });
  if (!params.success) {
    return FAILED;
  }
  const answer = await api.resendInvite(params.data.id);
  if (answer.ok) {
    const { mail, link, nextResendAt } = answer.data;
    changed('invite resent', params.data.id);
    return { kind: 'resent', mail, link: link ?? null, nextResendAt };
  }
  if (answer.kind === 'too_soon') {
    return { kind: 'wait', until: await waitUntil(params.data.id) };
  }
  return answer.kind === 'invalid' ? FAILED : reasonOf(answer, ONE_INVITE);
}

/** Ends an invite. The person never signed in, so the API deactivates them with it. */
export async function cancelInvite(id: unknown): Promise<CancelResult> {
  const params = PersonParams.safeParse({ id });
  if (!params.success) {
    return FAILED;
  }
  const answer = await api.cancelInvite(params.data.id);
  if (!answer.ok) {
    return answer.kind === 'invalid' ? FAILED : reasonOf(answer, ONE_INVITE);
  }
  changed('invite cancelled', params.data.id);
  return { kind: 'cancelled' };
}
