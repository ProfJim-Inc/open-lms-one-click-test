import { INVITE_LIMITS, type MailOutcome } from '@open-lms/contracts';
import { recordInviteMail, type Database } from '@open-lms/db';
import { type Log } from '../http/request-context.js';
import { inviteMessage } from '../mail/invite-message.js';
import { type MailResult } from '../mail/mailer.js';
import { ensureAccounts, ensureAccountWithin, personFor } from './account-step.js';
import { inviteUrl, type LinkSecret } from './link.js';
import { type ReadySetup } from './setup.js';

export interface InviteDeps {
  db: Database;
  setup: ReadySetup;
  log: Log;
}

/** Who the mails of one request are from. */
export interface Sender {
  organisationId: string;
  organisationName: string;
  inviterName?: string;
}

export interface ToSend {
  inviteId: string;
  personId: string;
  email: string;
  secret: LinkSecret;
  /** The names of the roles they hold. */
  roles: readonly string[];
  /** Whether one of those needs a one-time code. */
  secondStep: boolean;
}

/** `link` only when no mail went out, so whoever invited can pass it on by hand. */
export interface Sent {
  mail: MailOutcome;
  link?: string;
}

// Mails one link and writes down how it went. Logs ids only: never the address or the link.
async function mailInvite(deps: InviteDeps, from: Sender, item: ToSend): Promise<MailResult> {
  const { db, setup, log } = deps;
  const { inviteId, personId, email, secret, roles, secondStep } = item;
  const result = await setup.mailer.send({
    to: email,
    ...inviteMessage({
      organisationName: from.organisationName,
      inviterName: from.inviterName,
      recipientEmail: email,
      inviteUrl: inviteUrl(setup.webOrigin, secret),
      expiresInDays: INVITE_LIMITS.expiryDays,
      joining: { roles, secondStep, choosesPassword: setup.accounts.firstPassword !== undefined },
    }),
  });
  await recordInviteMail(db, { inviteId, tokenHash: secret.hash }, result.outcome);
  if (result.outcome === 'sent') {
    log({ level: 'info', msg: 'invite sent', personId, inviteId });
  }
  if (result.outcome === 'failed') {
    log({ level: 'warn', msg: 'invite mail failed', personId, inviteId, reason: result.reason });
  }
  return result;
}

const LATE: MailResult = { outcome: 'failed', reason: 'DEADLINE' };

/**
 * One mail, answered within `ms` whatever the mail server does. A mail that is still on its way
 * then is answered as failed, and how it really went is written down when it is known: the
 * request does not have to be there for that.
 */
async function mailWithin(
  deps: InviteDeps,
  from: Sender,
  item: ToSend,
  ms: number,
): Promise<MailResult> {
  const { personId, inviteId } = item;
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<MailResult>((resolve) => {
    timer = setTimeout(() => {
      deps.log({
        level: 'warn',
        msg: 'invite mail failed',
        personId,
        inviteId,
        reason: 'DEADLINE',
      });
      resolve(LATE);
    }, ms);
  });
  const mailed = mailInvite(deps, from, item).catch((): MailResult => {
    return { outcome: 'failed', reason: 'ERROR' };
  });
  try {
    return await Promise.race([mailed, late]);
  } finally {
    clearTimeout(timer);
  }
}

const toSent = (deps: InviteDeps, item: ToSend, result: MailResult): Sent =>
  result.outcome === 'sent'
    ? { mail: 'sent' }
    : { mail: result.outcome, link: inviteUrl(deps.setup.webOrigin, item.secret) };

/** Makes the account, then mails one link: each within its own time. */
export async function sendInvite(deps: InviteDeps, from: Sender, item: ToSend): Promise<Sent> {
  const { accounts, accountTimeoutMs: ms } = deps.setup;
  const wanted = { person: personFor(from, item), inviteId: item.inviteId, ms };
  await ensureAccountWithin({ accounts, log: deps.log }, wanted);
  return toSent(deps, item, await mailWithin(deps, from, item, deps.setup.sendTimeoutMs));
}

const AT_ONCE = 5;
// The server said no to this address or this message. Anything else is about the connection,
// and the next mail would meet the same.
const ABOUT_THE_MAIL = /^(EENVELOPE|EMESSAGE)\b/;
const stopsTheRest = (result: MailResult): boolean =>
  result.outcome === 'failed' && !ABOUT_THE_MAIL.test(result.reason);

// Not tried: the time was up, or the mail server could not be reached for an earlier one.
async function skip(deps: InviteDeps, item: ToSend): Promise<MailResult> {
  const { inviteId, secret } = item;
  await recordInviteMail(deps.db, { inviteId, tokenHash: secret.hash }, 'failed');
  return { outcome: 'failed', reason: 'SKIPPED' };
}

/**
 * The accounts of one request, then its mails: a few at a time, all within one deadline that
 * starts once the accounts are done. An address not mailed by then, or after the mail server
 * could not be reached, is answered as failed with its link.
 */
export async function sendInvites(
  deps: InviteDeps,
  from: Sender,
  items: readonly ToSend[],
): Promise<Map<string, Sent>> {
  const sent = new Map<string, Sent>();
  await ensureAccounts(deps, from, items);
  const deadline = Date.now() + deps.setup.batchTimeoutMs;
  const queue = [...items];
  let stopped = false;
  const work = async (): Promise<void> => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const left = Math.min(deadline - Date.now(), deps.setup.sendTimeoutMs);
      const result =
        stopped || left <= 0 ? await skip(deps, item) : await mailWithin(deps, from, item, left);
      stopped ||= stopsTheRest(result);
      sent.set(item.email, toSent(deps, item, result));
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  if (stopped || Date.now() >= deadline) {
    deps.log({ level: 'warn', msg: 'invite mails cut short', mails: items.length });
  }
  return sent;
}
