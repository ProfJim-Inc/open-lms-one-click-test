import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '@open-lms/contracts';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { seedPrincipal } from './people.js';
import { scimClient } from './scim.js';
import { signedInAs } from './test-app.js';
import { createApp } from '../app.js';
import { type RouteInfo } from '../http/route.js';
import { testAccess } from '../mcp/__tests__/access-fixture.js';
import { rpc } from '../mcp/__tests__/mcp-client.js';

const UNKNOWN = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

// Everyone may do everything, so each route answers for itself rather than with a 403.
async function appForAll() {
  const admin = await seedPrincipal(t, org, 'admin');
  const all = { ...admin, permissions: [...PERMISSIONS] };
  return {
    app: createApp({ db: t.db, authenticate: signedInAs(all), mcp: testAccess(signedInAs(all)) }),
    admin: all,
  };
}

describe('every route that is not public', () => {
  it('answers, whatever it answers, with no-store', async () => {
    const { app, admin } = await appForAll();
    const routes = (app.locals.routes as RouteInfo[]).filter((route) => route.access !== 'public');
    const answers: { route: string; status: number; cache: unknown }[] = [];

    for (const { method, path } of routes) {
      const concrete = path.replace(/:\w+/g, (name) => (name === ':userId' ? admin.id : UNKNOWN));
      const res = await request(app)[method](concrete).send({});
      answers.push({
        route: `${method} ${path}`,
        status: res.status,
        cache: res.headers['cache-control'],
      });
    }

    expect(routes.length).toBeGreaterThan(10);
    expect(answers.filter((answer) => answer.cache !== 'no-store')).toEqual([]);
    // Errors are covered elsewhere: these show the walk reaches real answers too.
    const succeeded = answers.filter((answer) => answer.status < 300).map((answer) => answer.route);
    expect(succeeded).toEqual(
      expect.arrayContaining([
        'get /me',
        'get /me/profile',
        'get /me/mcp-connection',
        'get /me/consents',
        'get /people',
        'get /groups',
      ]),
    );
  });
});

describe('the answers outside the route helper', () => {
  it('from /scim/v2 are not to be stored, with a token and without one', async () => {
    const scim = await scimClient(t, org);
    const listed = await scim.call('get', '/Users');
    const app = createApp({ db: t.db });
    const refused = await request(app).get('/scim/v2/Users');

    expect([listed.status, listed.headers['cache-control']]).toEqual([200, 'no-store']);
    expect([refused.status, refused.headers['cache-control']]).toEqual([401, 'no-store']);
  });

  it('from /mcp are not to be stored', async () => {
    const { app } = await appForAll();

    const listed = await rpc(app, 'any', 'tools/list');
    const opened = await request(app).get('/mcp');

    expect([listed.status, listed.headers['cache-control']]).toEqual([200, 'no-store']);
    expect([opened.status, opened.headers['cache-control']]).toEqual([405, 'no-store']);
  });
});
