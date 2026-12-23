import { schema } from '@open-lms/db';
import { seedPerson, type TestDb } from '@open-lms/db/testing';
import { eq } from 'drizzle-orm';
import { createAuthenticate } from '../auth/authenticate.js';
import { loadPrincipal } from '../auth/principal.js';
import { createTokenVerifier } from '../auth/token.js';
import { type Authenticate } from '../http/route.js';
import {
  AUDIENCE,
  ISSUER,
  startIdentityProvider,
  type FakeIdentityProvider,
} from './identity-provider.js';

export interface Caller {
  userId: string;
  token: string;
}

export interface SignIn {
  idp: FakeIdentityProvider;
  /** #24's real sign-in: token checked against the fake provider, principal from the tables. */
  authenticate: Authenticate;
  /** A token for a person already in the tables, as if they had signed in before. */
  tokenFor: (userId: string) => Promise<string>;
  /** A new active person, with an org-wide role when one is named. */
  caller: (organisationId: string, role?: string) => Promise<Caller>;
}

export async function startSignIn(db: TestDb): Promise<SignIn> {
  const idp = await startIdentityProvider();
  const verify = createTokenVerifier({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE });
  const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(db, claims));

  const tokenFor = async (userId: string): Promise<string> => {
    const subject = `subject-${userId}`;
    await db.update(schema.users).set({ externalId: subject }).where(eq(schema.users.id, userId));
    return idp.token({ sub: subject });
  };

  const caller = async (organisationId: string, role?: string): Promise<Caller> => {
    const userId = await seedPerson(db, organisationId, { status: 'active' });
    if (role) {
      await db.insert(schema.roleAssignments).values({ organisationId, userId, role });
    }
    return { userId, token: await tokenFor(userId) };
  };

  return { idp, authenticate, tokenFor, caller };
}
