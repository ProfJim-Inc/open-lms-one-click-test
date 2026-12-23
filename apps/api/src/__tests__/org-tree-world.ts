import { type Express } from 'express';
import request, { type Test } from 'supertest';
import { schema } from '@open-lms/db';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type TestDb,
} from '@open-lms/db/testing';
import { createApp } from '../app.js';
import { createAuthenticate } from '../auth/authenticate.js';
import { loadPrincipal } from '../auth/principal.js';
import { createTokenVerifier } from '../auth/token.js';
import { AUDIENCE, ISSUER, startIdentityProvider } from './identity-provider.js';

export interface Caller {
  id: string;
  /** The `Authorization` header of a token signed for this person. */
  auth: string;
}

export interface World {
  db: TestDb;
  app: Express;
  /** A person who has signed in, holding these roles across the organisation. */
  signedIn: (organisationId: string, ...roles: string[]) => Promise<Caller>;
  /** Gives a role over one unit, straight in the table. */
  giveOver: (organisationId: string, userId: string, orgUnitId: string) => Promise<void>;
  as: (caller: Caller) => Calls;
  close: () => Promise<void>;
}

export interface Calls {
  get: (path: string) => Test;
  post: (path: string) => Test;
  put: (path: string) => Test;
  patch: (path: string) => Test;
  delete: (path: string) => Test;
}

/** The real app over the real tables, with a local sign-in server that signs real tokens. */
export async function openWorld(): Promise<World> {
  const idp = await startIdentityProvider();
  const t = await openTestDb();
  const verify = createTokenVerifier({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE });
  const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims));
  const app = createApp({ authenticate, db: t.db });
  let people = 0;

  const signedIn = async (organisationId: string, ...roles: string[]): Promise<Caller> => {
    people += 1;
    const subject = `subject-${people}`;
    const id = await seedPerson(t.db, organisationId, { externalId: subject, status: 'active' });
    if (roles.length > 0) {
      await t.db
        .insert(schema.roleAssignments)
        .values(roles.map((role) => ({ organisationId, userId: id, role })));
    }
    return { id, auth: `Bearer ${await idp.token({ sub: subject })}` };
  };

  const giveOver = async (organisationId: string, userId: string, orgUnitId: string) => {
    await t.db
      .insert(schema.roleAssignments)
      .values({ organisationId, userId, orgUnitId, role: 'manager' });
  };

  const as = ({ auth }: Caller): Calls => {
    const send = (method: keyof Calls) => (path: string) =>
      request(app)[method](path).set('authorization', auth);
    return {
      get: send('get'),
      post: send('post'),
      put: send('put'),
      patch: send('patch'),
      delete: send('delete'),
    };
  };

  const close = async () => {
    await idp.close();
    await t.close();
  };

  return { db: t.db, app, signedIn, giveOver, as, close };
}

/**
 * Head office
 *   Sales          (division)
 *     Sales North
 *       Leeds
 *     Sales South
 *   Support
 */
export async function seedTree(db: TestDb) {
  const org = await seedOrganisation(db);
  const unit = (name: string, parentId?: string, kind: 'team' | 'division' = 'team') =>
    seedUnit(db, org, { name, parentId, kind });
  const head = await unit('Head office');
  const sales = await unit('Sales', head, 'division');
  const north = await unit('Sales North', sales);
  const leeds = await unit('Leeds', north);
  const south = await unit('Sales South', sales);
  const support = await unit('Support', head);
  return { org, head, sales, north, leeds, south, support };
}

export type Tree = Awaited<ReturnType<typeof seedTree>>;

export const place = (db: TestDb, organisationId: string, orgUnitId: string, userId: string) =>
  db.insert(schema.orgUnitMembers).values({ organisationId, orgUnitId, userId });

export const namesIn = (body: unknown): string[] =>
  (body as { items: { name: string }[] }).items.map((item) => item.name);
