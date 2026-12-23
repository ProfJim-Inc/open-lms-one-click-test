import { type Express } from 'express';
import request from 'supertest';
import { type Role } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { createLogger } from '@open-lms/logger';
import { captureLogs } from '@open-lms/logger/testing';
import { createApp, type AppOptions } from '../app.js';
import { createAuthenticate } from '../auth/authenticate.js';
import { loadPrincipal } from '../auth/principal.js';
import { createTokenVerifier } from '../auth/token.js';
import { testAccess } from '../mcp/__tests__/access-fixture.js';
import { AUDIENCE, ISSUER, startIdentityProvider } from './identity-provider.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface Actor {
  token: string;
  id: string;
  organisationId: string;
  /** Sends a request as this person, with a token signed by the test sign-in server. */
  call: (method: Method, path: string, body?: object) => Promise<request.Response>;
  /** Sends a file as this person. */
  upload: (
    path: string,
    bytes: Buffer,
    contentType?: string,
    method?: 'put' | 'post',
  ) => Promise<request.Response>;
}

export interface World {
  server: Express;
  db: OpenTestDb['db'];
  org: string;
  otherOrg: string;
  /** Every line the app has logged so far. */
  logLines: () => Record<string, unknown>[];
  /** A person who has signed in, with the given organisation-wide roles. */
  actor: (roles?: Role[], organisationId?: string) => Promise<Actor>;
  close: () => Promise<void>;
}

let subjects = 0;

interface WorldOptions extends Omit<Partial<AppOptions>, 'mcp'> {
  mcp?: boolean;
}

/** The real app on the real tables, with real signed tokens: only the sign-in server is local. */
export async function openWorld({ mcp = false, ...options }: WorldOptions = {}): Promise<World> {
  const idp = await startIdentityProvider();
  const t = await openTestDb();
  const org = await seedOrganisation(t.db);
  const otherOrg = await seedOrganisation(t.db);
  const capture = captureLogs();
  const verify = createTokenVerifier({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE });
  const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims));
  const server = createApp({
    mcp: mcp ? testAccess(authenticate) : undefined,
    authenticate,
    db: t.db,
    logger: createLogger({ service: 'api', destination: capture.stream }),
    ...options,
  });

  const actor = async (roles: Role[] = [], organisationId = org): Promise<Actor> => {
    subjects += 1;
    const subject = `subject-${subjects}`;
    const id = await seedPerson(t.db, organisationId, { externalId: subject, status: 'active' });
    for (const role of roles) {
      await t.db.insert(schema.roleAssignments).values({ organisationId, userId: id, role });
    }
    const token = await idp.token({ sub: subject });
    const call: Actor['call'] = (method, path, body) => {
      const sent = request(server)[method](path).set('authorization', `Bearer ${token}`);
      return body === undefined ? sent : sent.send(body);
    };
    const upload: Actor['upload'] = (
      path,
      bytes,
      contentType = 'application/zip',
      method = 'put',
    ) => {
      const sent = request(server)[method](path);
      return sent
        .set('authorization', `Bearer ${token}`)
        .set('content-type', contentType)
        .send(bytes);
    };
    return { id, organisationId, call, upload, token };
  };

  const close = async (): Promise<void> => {
    await idp.close();
    await t.close();
  };
  return { server, db: t.db, org, otherOrg, logLines: capture.lines, actor, close };
}
