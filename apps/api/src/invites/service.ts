import {
  INVITE_LIMITS,
  type InviteOpenResponse,
  type InviteResendResponse,
  type InviteResult,
  type InvitesBody,
  type InvitesResponse,
  type Person,
} from '@open-lms/contracts';
import {
  cancelInvite,
  createInvites,
  organisationNameOf,
  replaceInviteLink,
  wasNotMailed,
  type InvitedRow,
  type LinkTerms,
  type PeopleActor,
} from '@open-lms/db';
import { type Principal } from '../auth/principal.js';
import { refusalOf, toPerson } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';
import { installFact } from './accounts.js';
import { readAddresses, type Address } from './addresses.js';
import { landingOf } from './landing.js';
import { liveInviteOf, type LinkDeps } from './held.js';
import { newLinkSecret, type LinkSecret } from './link.js';
import { accountOf, type StateDeps } from './account-state.js';
import { nothingToCancel, refuseBatch, relinkRefusal } from './refusals.js';
import { sendInvite, sendInvites, type InviteDeps, type Sender, type Sent } from './send.js';
import { itemsOf, standingNow } from './standing.js';

const RULES = { people: peoplePolicy('people.manage'), roles: peoplePolicy('roles.manage') };
const DAY_MS = 24 * 60 * 60 * 1000;
const GAP_MS = INVITE_LIMITS.resendSeconds * 1000;

const termsAt = (now: Date): LinkTerms => ({
  now,
  expiresAt: new Date(now.getTime() + INVITE_LIMITS.expiryDays * DAY_MS),
  minGapMs: GAP_MS,
});

/** Who asked: the person the records name, and the name the mail may give. */
export interface Asker {
  actor: PeopleActor;
  principal: Principal;
}

async function senderOf({ db }: InviteDeps, { principal }: Asker): Promise<Sender> {
  const { organisationId } = principal;
  return {
    organisationId,
    organisationName: (await organisationNameOf(db, organisationId)) ?? '',
    inviterName: principal.displayName ?? undefined,
  };
}

function resultOf({ typed, email }: Address, row?: InvitedRow, sent?: Sent): InviteResult {
  if (email === undefined || row === undefined) {
    return { email: typed, outcome: 'invalid' };
  }
  if (row.outcome === 'already_member') {
    const { personId, deactivated: gone } = row;
    const marks = gone
      ? { deactivated: true, hasSignedIn: gone.signedIn, canReactivate: gone.manageable }
      : {};
    return { email, outcome: 'already_member', personId, ...marks };
  }
  return { email, outcome: 'invited', personId: row.personId, ...(sent ?? { mail: 'failed' }) };
}

const count = <T>(items: readonly T[], is: (item: T) => boolean): number => items.filter(is).length;

function logCreated({ log }: InviteDeps, body: InvitesBody, results: readonly InviteResult[]) {
  log({
    level: 'info',
    msg: 'invite created',
    invited: count(results, (result) => result.outcome === 'invited'),
    alreadyMember: count(results, (result) => result.outcome === 'already_member'),
    deactivated: count(results, (result) => result.deactivated === true),
    invalid: count(results, (result) => result.outcome === 'invalid'),
    mailed: count(results, (result) => result.mail === 'sent'),
    ...(body.role === undefined ? {} : { role: body.role }),
    ...(body.unitId === undefined ? {} : { unitId: body.unitId }),
  });
}

/** Invites every address of a list. A role or unit that cannot be given refuses all of it. */
export async function inviteMany(
  deps: InviteDeps,
  asker: Asker,
  body: InvitesBody,
): Promise<InvitesResponse> {
  const addresses = readAddresses(body.emails);
  const secrets = new Map<string, LinkSecret>();
  const invites = addresses.flatMap(({ email }) => {
    const secret = newLinkSecret();
    return email === undefined
      ? []
      : [{ email, tokenHash: secrets.set(email, secret) && secret.hash }];
  });
  const terms = termsAt(new Date());
  const batch = { invites, role: body.role, unitId: body.unitId, ...terms };
  const outcome = await createInvites(deps.db, asker.actor, RULES, batch);
  if (!outcome.ok) {
    refuseBatch(outcome.refused);
  }
  const rows = new Map(outcome.rows.map((row) => [row.email, row]));
  const toSend = await itemsOf(deps.db, outcome.rows, { secrets, role: body.role, now: terms.now });
  const sent = await sendInvites(deps, await senderOf(deps, asker), toSend);
  const results = addresses.map((address) =>
    resultOf(address, rows.get(address.email ?? ''), sent.get(address.email ?? '')),
  );
  logCreated(deps, body, results);
  return { results, ...installFact(deps.setup.accounts) };
}

/** A new link for someone still waiting to sign in, mailed again. Their first when they hold none. */
export async function resendInvite(
  deps: InviteDeps,
  asker: Asker,
  personId: string,
): Promise<InviteResendResponse> {
  const secret = newLinkSecret();
  const terms = termsAt(new Date());
  const link = { tokenHash: secret.hash, ...terms };
  const outcome = await replaceInviteLink(deps.db, asker.actor, RULES.people, personId, link);
  if (!outcome.ok) {
    throw relinkRefusal(outcome);
  }
  const { inviteId, email, sendCount } = outcome.invite;
  const from = await senderOf(deps, asker);
  const standing = await standingNow(deps.db, secret, terms.now);
  const sent = await sendInvite(deps, from, { inviteId, personId, email, secret, ...standing });
  deps.log({ level: 'info', msg: 'invite resent', personId, inviteId, sendCount, mail: sent.mail });
  // Nobody waits when nothing was mailed: the next link may be made at once.
  const wait = wasNotMailed(sent.mail) ? 0 : GAP_MS;
  return {
    ...sent,
    sentAt: terms.now.toISOString(),
    nextResendAt: new Date(terms.now.getTime() + wait).toISOString(),
    ...installFact(deps.setup.accounts),
  };
}

/** Ends the invite by deactivating the person who never signed in. */
export async function cancelInviteOf(
  deps: InviteDeps,
  asker: Asker,
  personId: string,
): Promise<Person> {
  const outcome = await cancelInvite(deps.db, asker.actor, RULES.people, personId);
  if (!outcome.ok) {
    throw outcome.refused === 'no_invite' ? nothingToCancel() : refusalOf(outcome.refused);
  }
  deps.log({ level: 'info', msg: 'invite cancelled', personId });
  return toPerson(outcome.person);
}

/** What the page behind a link shows. */
export async function openInvite(
  deps: LinkDeps & StateDeps,
  token: string,
): Promise<InviteOpenResponse> {
  const found = await liveInviteOf(deps, token);
  deps.log({
    level: 'info',
    msg: 'invite opened',
    personId: found.personId,
    inviteId: found.inviteId,
  });
  return {
    organisationName: found.organisationName,
    email: found.email,
    landing: landingOf(found.roles),
    account: await accountOf(deps, found),
  };
}
