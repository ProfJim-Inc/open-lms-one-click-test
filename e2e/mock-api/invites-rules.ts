// The invite rules, in the order the real API checks them (apps/api/src/invites and
// packages/db/src/invites). Typed against the contracts, so a changed shape fails type-check.
import { randomUUID } from 'node:crypto';
import type {
  INVITE_LIMITS as ContractLimits,
  InviteLanding,
  InviteOpenResponse,
  InviteResendResponse,
  InviteResult,
  MailOutcome,
  Person,
  Role,
} from '@open-lms/contracts';
import { readEmail } from './people-input.ts';
import {
  change,
  createPerson,
  giveRole,
  permissionsOf,
  type Outcome,
  type Refusal,
  type Scene,
} from './people-rules.ts';

export const INVITE_LIMITS = {
  emails: 100,
  entry: 1000,
  expiryDays: 7,
  resendSeconds: 60,
  token: 200,
  passwordMin: 8,
  passwordMax: 128,
} as const satisfies typeof ContractLimits;
export const MOCK_ORGANISATION_NAME = 'Harbour Training';

const DAY_MS = 24 * 60 * 60 * 1000;
const after = (iso: string, ms: number): string => new Date(Date.parse(iso) + ms).toISOString();
const roleNames = (person: Person): string[] => person.roles.map((held) => held.role);

/** Who a link was made for. The person is looked up again each time it is opened. */
export interface MockLink {
  people: Person[];
  personId: string;
}

export interface InviteScene extends Scene {
  /** How every mail goes for this token: a test sets it (see helpers/people-api.ts). */
  mail: MailOutcome;
  webUrl: string;
  links: Map<string, MockLink>;
  hasUnit: (id: string) => boolean;
}

export interface NewInvites {
  emails: string[];
  role?: Role;
  unitId?: string;
}

export type InviteRefusal = Refusal | 'unit_not_found' | 'no_invite' | 'too_soon';
type Refused = { ok: false; refused: InviteRefusal; nextResendAt?: string };
export type InvitesOutcome = { ok: true; results: InviteResult[] } | Refused;
export type ResendOutcome = { ok: true; answer: InviteResendResponse } | Refused;
export type CancelOutcome = Outcome | Refused;

/** The admin area opens for anyone whose roles give at least one permission. */
export const landingOf = (roles: readonly string[]): InviteLanding =>
  permissionsOf(roles).length > 0 ? '/admin' : '/';

const isWaiting = (person: Person): boolean => person.status === 'invited' && !person.hasSignedIn;

// A new link takes the place of the one before it, which stops working.
function linkFor(scene: InviteScene, person: Person): string {
  for (const [token, link] of scene.links) {
    if (link.people === scene.people && link.personId === person.id) {
      scene.links.delete(token);
    }
  }
  const token = `mock-${randomUUID()}`;
  scene.links.set(token, { people: scene.people, personId: person.id });
  return `${scene.webUrl}/invite/${token}`;
}

const linkShown = (mail: MailOutcome, link: string): { link?: string } =>
  mail === 'sent' ? {} : { link };

// Asked before the first write, so a refused role or unit leaves nobody added.
function refusalFirst(scene: InviteScene, given: NewInvites): InviteRefusal | undefined {
  const me = scene.people.find((person) => person.id === scene.actorId);
  const mine = permissionsOf(me ? roleNames(me) : []);
  if (given.role !== undefined) {
    if (!mine.includes('roles.manage')) {
      return 'not_allowed';
    }
    if (!permissionsOf([given.role]).every((permission) => mine.includes(permission))) {
      return 'role_above_actor';
    }
  }
  return given.unitId !== undefined && !scene.hasUnit(given.unitId) ? 'unit_not_found' : undefined;
}

const nextResendOf = (sentAt: string): string => after(sentAt, INVITE_LIMITS.resendSeconds * 1000);

/** Nothing was mailed: the mail did not go out, or mail is off and the link was only shown. */
const wasNotMailed = (mail: MailOutcome): boolean => mail !== 'sent';

// A link that no longer opens holds nobody back, and neither does one that was never mailed.
function waitOf(scene: InviteScene, { invite }: Person): string | undefined {
  if (!invite || wasNotMailed(invite.mail) || scene.now >= invite.expiresAt) {
    return undefined;
  }
  const next = nextResendOf(invite.sentAt);
  return scene.now < next ? next : undefined;
}

/** Their first invite, or a new link for the one they hold. */
function issue(scene: InviteScene, person: Person): string {
  person.invite = {
    sentAt: scene.now,
    expiresAt: after(scene.now, INVITE_LIMITS.expiryDays * DAY_MS),
    sendCount: (person.invite?.sendCount ?? 0) + 1,
    mail: scene.mail,
  };
  return linkFor(scene, person);
}

// Someone still waiting to sign in is invited; anyone else with the address is left as they are.
const withinReach = (scene: InviteScene, known: Person): boolean =>
  change(scene, known.id, () => undefined).ok;

function mayInvite(scene: InviteScene, known: Person): boolean {
  return isWaiting(known) && withinReach(scene, known) && waitOf(scene, known) === undefined;
}

// Left as they are. A deactivated person is told apart, with what decides their way back.
function knownAs(scene: InviteScene, email: string, known: Person): InviteResult {
  const result: InviteResult = { email, outcome: 'already_member', personId: known.id };
  if (known.status !== 'deactivated') {
    return result;
  }
  const canReactivate = withinReach(scene, known);
  return { ...result, deactivated: true, hasSignedIn: known.hasSignedIn, canReactivate };
}

function inviteOne(scene: InviteScene, email: string, role: Role | undefined): InviteResult {
  const known = scene.people.find((person) => person.email === email);
  if (known && !mayInvite(scene, known)) {
    return knownAs(scene, email, known);
  }
  const made = known ?? createPerson(scene, { email, displayName: null });
  const madeId = 'id' in made ? made.id : made.ok && made.person.id;
  const person = scene.people.find((candidate) => candidate.id === madeId);
  if (!person) {
    return { email, outcome: 'invalid' };
  }
  if (role !== undefined) {
    giveRole({ ...scene, permission: 'roles.manage' }, person.id, role);
  }
  const link = issue(scene, person);
  return {
    email,
    outcome: 'invited',
    personId: person.id,
    mail: scene.mail,
    ...linkShown(scene.mail, link),
  };
}

/** One result for each different address, in the order given. An empty entry gets none. */
export function sendInvites(scene: InviteScene, given: NewInvites): InvitesOutcome {
  const refused = refusalFirst(scene, given);
  if (refused) {
    return { ok: false, refused };
  }
  const seen = new Set<string>();
  const results: InviteResult[] = [];
  for (const entry of given.emails.map((typed) => typed.trim())) {
    const email = readEmail(entry);
    const key = email ?? entry;
    if (entry === '' || seen.has(key)) {
      continue;
    }
    seen.add(key);
    results.push(
      email === undefined
        ? { email: entry, outcome: 'invalid' }
        : inviteOne(scene, email, given.role),
    );
  }
  return { ok: true, results };
}

/** A new link for a waiting person: in place of the one they hold, or their first. */
export function resendInvite(scene: InviteScene, id: string): ResendOutcome {
  let tried: ResendOutcome = { ok: false, refused: 'no_invite' };
  const outcome = change(scene, id, (_scene, _me, target) => {
    if (!isWaiting(target)) {
      return undefined;
    }
    const nextResendAt = waitOf(scene, target);
    if (nextResendAt) {
      tried = { ok: false, refused: 'too_soon', nextResendAt };
      return undefined;
    }
    const answer = {
      mail: scene.mail,
      ...linkShown(scene.mail, issue(scene, target)),
      sentAt: scene.now,
      nextResendAt: wasNotMailed(scene.mail) ? scene.now : nextResendOf(scene.now),
    };
    tried = { ok: true, answer };
    return undefined;
  });
  return outcome.ok ? tried : outcome;
}

/** Ends the invite and deactivates the person who never signed in. */
export function cancelInvite(scene: InviteScene, id: string): CancelOutcome {
  let found = false;
  const outcome = change(scene, id, ({ now }, _me, target) => {
    if (!isWaiting(target) || !target.invite) {
      return undefined;
    }
    found = true;
    Object.assign(target, {
      status: 'deactivated',
      deactivatedAt: now,
      updatedAt: now,
      invite: null,
    });
    return undefined;
  });
  return outcome.ok && !found ? { ok: false, refused: 'no_invite' } : outcome;
}

/** What the page behind a link is told, or nothing when the link no longer works. */
export function openInvite(
  links: ReadonlyMap<string, MockLink>,
  token: string,
  now: string,
): InviteOpenResponse | undefined {
  const link = links.get(token);
  const person = link?.people.find((candidate) => candidate.id === link.personId);
  if (!person || !isWaiting(person) || !person.invite || person.invite.expiresAt <= now) {
    return undefined;
  }
  return {
    organisationName: MOCK_ORGANISATION_NAME,
    email: person.email,
    landing: landingOf(roleNames(person)),
  };
}

/** Whether the person already came in through this link, which no longer opens. */
export function acceptedInvite(links: ReadonlyMap<string, MockLink>, token: string): boolean {
  const link = links.get(token);
  const person = link?.people.find((candidate) => candidate.id === link.personId);
  return person?.hasSignedIn === true;
}
