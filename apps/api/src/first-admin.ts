import { z } from 'zod';
import { type Role } from '@open-lms/contracts';
import { bootstrapFirstAdmin, type Database, type FirstAdminResult } from '@open-lms/db';
import { reasonOf } from './errors.js';
import { type Log } from './http/request-context.js';

type Env = Record<string, string | undefined>;

const FIRST_ADMIN_ROLE: Role = 'it_admin';
const Email = z.email();
const SETTING = 'BOOTSTRAP_ADMIN_EMAIL';

const OUTCOME: Record<FirstAdminResult, { level: 'info' | 'error'; msg: string }> = {
  granted: {
    level: 'info',
    msg: `${SETTING}: that person is IT admin and can sign in. Remove the setting once they have.`,
  },
  ignored: {
    level: 'info',
    msg: `${SETTING} ignored: an IT admin with a direct grant has already signed in. Remove the setting.`,
  },
  deactivated: {
    level: 'error',
    msg: `${SETTING} names a deactivated person, so nobody can sign in with it. Use another address.`,
  },
  ambiguous: {
    level: 'error',
    msg: `${SETTING} belongs to more than one person, so nobody can sign in with it. Use another address.`,
  },
  sample: {
    level: 'error',
    msg: `${SETTING} names a person in the sample organisation, who cannot be the first admin. Use another address.`,
  },
};

/**
 * BOOTSTRAP_ADMIN_EMAIL names the person who sets the install up. They become IT admin and get
 * in once the identity provider confirms that email. Only a signed-in, active IT admin with a
 * direct grant stops recovery. Remove the setting after setup.
 */
export async function ensureFirstAdmin(db: Database, env: Env, log: Log): Promise<void> {
  const email = env[SETTING]?.trim();
  if (!email) {
    return;
  }
  // The address is kept out of every message: start-up errors end up in logs.
  if (!Email.safeParse(email).success) {
    throw new Error(`${SETTING} is not an email address`);
  }
  const result = await bootstrapFirstAdmin(db, {
    email,
    organisationName: 'My organisation',
    role: FIRST_ADMIN_ROLE,
  }).catch((err: unknown) => {
    throw new Error(`Could not set up the first admin: ${reasonOf(err)}`);
  });
  log(OUTCOME[result]);
}
