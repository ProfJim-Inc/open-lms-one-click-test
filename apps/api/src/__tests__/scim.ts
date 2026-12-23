import request from 'supertest';
import { type OpenTestDb } from '@open-lms/db/testing';
import { createApp } from '../app.js';
import { seedPrincipal } from './people.js';
import { signedInAs } from './test-app.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export async function scimClient(t: OpenTestDb, organisationId: string) {
  const admin = await seedPrincipal(t, organisationId, 'it_admin');
  const app = createApp({ db: t.db, authenticate: signedInAs(admin) });
  const issued = await request(app).post('/admin/scim/tokens').send({}).expect(201);
  const { id: tokenId, token } = issued.body as { id: string; token: string };
  const call = (method: Method, path: string, body?: object) => {
    const test = request(app)[method](`/scim/v2${path}`);
    test.auth(token, { type: 'bearer' }).set('Host', 'lms.example.test');
    return body === undefined ? test : test.set('Content-Type', 'application/scim+json').send(body);
  };
  return { call, tokenId, token, admin };
}
