import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { INVITE_MAIL_OUTCOMES, personInvites } from '../../schema.js';

const config = getTableConfig(personInvites);
const index = (name: string) => config.indexes.find((found) => found.config.name === name)?.config;
const column = (name: string) => config.columns.find((found) => found.name === name);

describe('person_invites', () => {
  it('goes with the person, in the person’s own organisation', () => {
    const toPerson = config.foreignKeys.find(
      (key) => key.onDelete === 'cascade' && key.getName().includes('user'),
    );
    const reference = toPerson?.reference();
    expect(reference?.columns.map((found) => found.name)).toEqual(['user_id', 'organisation_id']);
    expect(getTableConfig(reference!.foreignTable).name).toBe('users');
  });

  it('keeps the invite when the person who sent it is removed', () => {
    const toSender = config.foreignKeys.find((key) =>
      key.reference().columns.some((found) => found.name === 'invited_by'),
    );
    expect(toSender?.onDelete).toBe('set null');
  });

  it('finds an invite by the hash of its link, which no two invites share', () => {
    expect(index('person_invites_token_hash')).toMatchObject({
      unique: true,
      columns: [{ name: 'token_hash' }],
    });
  });

  it('lets a person hold one invite that is not cancelled', () => {
    const live = index('person_invites_one_live_per_person');
    expect(live).toMatchObject({ unique: true, columns: [{ name: 'user_id' }] });
    expect(live?.where).toBeDefined();
  });

  it.each(['token_hash', 'last_sent_at', 'send_count', 'expires_at', 'created_at'])(
    'always has %s',
    (name) => {
      expect(column(name)?.notNull).toBe(true);
    },
  );

  it('keeps one time for a link, the one the person is told', () => {
    expect(column('sent_at')).toBeUndefined();
  });

  it.each(['cancelled_at', 'accepted_at', 'last_mail_outcome', 'invited_by'])(
    'may be without %s',
    (name) => {
      expect(column(name)?.notNull).toBe(false);
    },
  );

  it('names the three ways a mail can go', () => {
    expect(INVITE_MAIL_OUTCOMES).toEqual(['sent', 'not_configured', 'failed']);
  });
});
