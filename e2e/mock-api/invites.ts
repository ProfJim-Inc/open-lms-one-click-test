// The invite routes of the mock API: the same paths, statuses and error codes as the real one
// (apps/api/src/routes/invites.ts). Links are kept for every token together, because the page
// behind a link is opened by someone who is not signed in.
import process from 'node:process';
import { INVITE_ACCEPTED, type ErrorDetail, type Role } from '@open-lms/contracts';
import { failure, withBody, withId, type Answer, type SentCode } from './answers.ts';
import { fixedLink, type FoundLink } from './invite-links.ts';
import {
  acceptedInvite,
  cancelInvite,
  INVITE_LIMITS,
  openInvite,
  resendInvite,
  sendInvites,
  type InviteRefusal,
  type InviteScene,
  type MockLink,
  type NewInvites,
} from './invites-rules.ts';
import { hasUnitNow } from './org-tree.ts';
import { bad, failed, readId, type Read } from './people-input.ts';
import { ROLES } from './people-rules.ts';
import type { Call, Route } from './people.ts';

const WEB_URL = process.env.LMS_WEB_URL ?? `http://localhost:${process.env.E2E_WEB_PORT ?? 3000}`;
const links = new Map<string, MockLink>();

const REFUSAL_CODES: Record<InviteRefusal, SentCode> = {
  not_found: 'not_found',
  unit_not_found: 'not_found',
  not_allowed: 'forbidden',
  above_actor: 'forbidden',
  role_above_actor: 'forbidden',
  deactivated: 'conflict',
  self: 'forbidden',
  own_admin_role: 'forbidden',
  last_holder: 'conflict',
  email_taken: 'conflict',
  email_fixed: 'conflict',
  no_invite: 'conflict',
  too_soon: 'too_many_requests',
};

function refusal(refused: InviteRefusal, nextResendAt?: string): Answer {
  const details: ErrorDetail[] | undefined = nextResendAt
    ? [{ path: 'nextResendAt', message: nextResendAt }]
    : undefined;
  return failure(REFUSAL_CODES[refused], details);
}

const KNOWN_FIELDS = ['emails', 'role', 'unitId'];

function readEntries(value: unknown): string[] | undefined {
  const fits =
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= INVITE_LIMITS.emails &&
    value.every((entry) => typeof entry === 'string' && entry.length <= INVITE_LIMITS.entry);
  return fits ? (value as string[]) : undefined;
}

type Fields = Record<string, unknown>;

function asFields(body: unknown): Fields | undefined {
  const plain = typeof body === 'object' && body !== null && !Array.isArray(body);
  return plain && Object.keys(body).every((key) => KNOWN_FIELDS.includes(key))
    ? (body as Fields)
    : undefined;
}

const roleOf = (value: unknown): Role | undefined => ROLES.find((name) => name === value);

function unitOf(value: unknown): string | undefined {
  const id = typeof value === 'string' ? readId(value) : undefined;
  return id?.ok ? id.value : undefined;
}

// A field that was given and could not be read; one left out is fine.
const wrong = (path: string, given: unknown, read: unknown): ErrorDetail[] =>
  given !== undefined && read === undefined ? [bad(path)] : [];

export function readInvites(body: unknown): Read<NewInvites> {
  const fields = asFields(body);
  if (!fields) {
    return failed(bad('body'));
  }
  const emails = readEntries(fields.emails);
  const role = roleOf(fields.role);
  const unitId = unitOf(fields.unitId);
  const details = [
    ...(emails ? [] : [bad('body.emails')]),
    ...wrong('body.role', fields.role, role),
    ...wrong('body.unitId', fields.unitId, unitId),
  ];
  return emails === undefined || details.length > 0
    ? failed(...details)
    : { ok: true, value: { emails, role, unitId } };
}

const sceneOf = (call: Call): InviteScene => ({
  people: call.state.people,
  actorId: call.actorId,
  permission: 'people.manage',
  now: new Date().toISOString(),
  mail: call.state.mail,
  webUrl: WEB_URL,
  links,
  hasUnit: (id) => hasUnitNow(call.token, id),
});

// As the API: said only by an install that makes the accounts, and left out otherwise.
const installFact = (call: Call): { makesAccounts?: true } =>
  call.state.makesAccounts ? { makesAccounts: true } : {};

function invite(call: Call): Answer {
  return withBody(readInvites(call.body), (given) => {
    const outcome = sendInvites(sceneOf(call), given);
    return outcome.ok
      ? { status: 200, body: { results: outcome.results, ...installFact(call) } }
      : refusal(outcome.refused);
  });
}

function resend(call: Call, parts: string[]): Answer {
  return withId(parts, (id) => {
    const outcome = resendInvite(sceneOf(call), id);
    return outcome.ok
      ? { status: 200, body: { ...outcome.answer, ...installFact(call) } }
      : refusal(outcome.refused, outcome.nextResendAt);
  });
}

function cancel(call: Call, parts: string[]): Answer {
  return withId(parts, (id) => {
    const outcome = cancelInvite(sceneOf(call), id);
    return outcome.ok ? { status: 200, body: outcome.person } : refusal(outcome.refused);
  });
}

// As the API answers on an install never told its web address: nobody is added, no link is made.
const NO_WEB_ADDRESS: ErrorDetail[] = [{ path: 'webAddress', message: 'not set' }];
const linked =
  (run: Route['run']): Route['run'] =>
  (call, parts) =>
    call.state.webKnown ? run(call, parts) : failure('conflict', NO_WEB_ADDRESS);

const ONE = String.raw`^\/people\/([^/]+)\/invite`;

export const INVITE_ROUTES: Route[] = [
  { method: 'POST', pattern: /^\/invites$/, access: 'people.manage', run: linked(invite) },
  {
    method: 'POST',
    pattern: new RegExp(`${ONE}\\/resend$`),
    access: 'people.manage',
    run: linked(resend),
  },
  { method: 'POST', pattern: new RegExp(`${ONE}\\/cancel$`), access: 'people.manage', run: cancel },
  {
    method: 'GET',
    pattern: /^\/mail\/status$/,
    access: 'people.manage',
    run: (call) => ({ status: 200, body: { configured: call.state.mail !== 'not_configured' } }),
  },
];

const OPEN = /^\/invites\/open\/([^/]+)$/;
export const isInviteOpenPath = (pathname: string): boolean => OPEN.test(pathname);

// A path that is not valid encoding is one more link that does not work.
export function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return '';
  }
}

const GONE = { kind: 'gone' } as const;

/** What a link leads to now: the page behind it, or why there is none. */
export function findLink(token: string): FoundLink {
  if (token.length > INVITE_LIMITS.token) {
    return GONE;
  }
  const fixed = fixedLink(token);
  if (fixed) {
    return fixed;
  }
  const invite = openInvite(links, token, new Date().toISOString());
  if (invite) {
    return { kind: 'open', invite };
  }
  return acceptedInvite(links, token) ? { kind: 'accepted' } : GONE;
}

/** Every link that does not work answers alike, but for the one the person came in through. */
export const linkRefusal = (why: 'accepted' | 'gone'): Answer =>
  failure('not_found', why === 'accepted' ? [{ ...INVITE_ACCEPTED }] : undefined);

/** The page behind a link, which needs no sign-in. */
export function answerInviteOpen(pathname: string): Answer {
  const found = findLink(decoded(OPEN.exec(pathname)?.[1] ?? ''));
  return found.kind === 'open' ? { status: 200, body: found.invite } : linkRefusal(found.kind);
}
