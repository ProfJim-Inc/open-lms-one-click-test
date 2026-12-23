import { type InvitesBody } from '@open-lms/contracts';
import { findOpenInvite, type Database, type InvitedRow } from '@open-lms/db';
import { secondStepFor } from './accounts.js';
import { type LinkSecret } from './link.js';
import { type ToSend } from './send.js';

/** What a mail says of someone's roles. */
type Standing = Pick<ToSend, 'roles' | 'secondStep'>;

const standingOf = (roles: readonly string[]): Standing => ({
  roles,
  secondStep: secondStepFor(roles),
});

/** By the roles the person holds now, read the way the routes behind the link read them. */
export async function standingNow(db: Database, secret: LinkSecret, now: Date): Promise<Standing> {
  const held = await findOpenInvite(db, secret.hash, now);
  return standingOf(held?.roles.map(({ role }) => role) ?? []);
}

export interface Batch {
  secrets: ReadonlyMap<string, LinkSecret>;
  role: InvitesBody['role'];
  now: Date;
}

/** The mails of one request. Someone new holds its role and no other; anyone else may hold more. */
export async function itemsOf(
  db: Database,
  rows: readonly InvitedRow[],
  { secrets, role, now }: Batch,
): Promise<ToSend[]> {
  const ofNew = standingOf(role === undefined ? [] : [role]);
  const items: ToSend[] = [];
  for (const row of rows) {
    const secret = secrets.get(row.email);
    if (row.outcome === 'invited' && secret) {
      const { email, personId, inviteId, wasWaiting } = row;
      const standing = wasWaiting ? await standingNow(db, secret, now) : ofNew;
      items.push({ email, personId, inviteId, secret, ...standing });
    }
  }
  return items;
}
