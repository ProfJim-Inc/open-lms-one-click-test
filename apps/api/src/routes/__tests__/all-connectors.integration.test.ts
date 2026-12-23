import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startFakeAccounts,
  type FakeAccounts,
  type FakeProvider,
} from '@open-lms/connectors/testing';
import { readableRecords } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { loggedApp } from '../../__tests__/logged-app.js';
import { startSignIn, type Caller, type SignIn } from '../../__tests__/sign-in.js';
import { logTo } from '../../http/request-context.js';
import { loadConnectors, type Connectors } from '../../modules/connectors/settings.js';
import { syncDue } from '../../modules/connectors/sync.js';

interface Sample {
  at: FakeProvider;
  /** What the provider answers for one person, in the shape its docs show. */
  data: FakeAccounts['data'];
  extra?: Record<string, unknown>;
  title: string;
}

const hubspot: FakeAccounts['data'] = (_account, { pathname }) => {
  if (pathname.startsWith('/crm/owners/')) {
    return { results: [{ id: '3', userId: 101 }] };
  }
  return pathname.endsWith('/deals/search')
    ? { results: [{ id: '11', properties: { dealname: 'Renewal' } }] }
    : { results: [] };
};
const jira: FakeAccounts['data'] = (_account, { pathname }) =>
  pathname.endsWith('/accessible-resources')
    ? [{ id: 's1', url: 'https://acme.atlassian.net', scopes: ['read:jira-work'] }]
    : { issues: [{ id: '10', key: 'APP-1', fields: { summary: 'Fix it' } }] };
const github: FakeAccounts['data'] = (_account, { searchParams }) => ({
  items: searchParams.get('q')?.startsWith('is:issue')
    ? [{ id: 1, title: 'A bug', html_url: 'https://github.com/acme/app/issues/1' }]
    : [],
});
const page = {
  id: '1b2c3d4e-0000-4000-8000-000000000001',
  properties: { Name: { type: 'title', title: [{ plain_text: 'Plan' }] } },
};
const file = {
  id: 'F1',
  name: 'Notes.docx',
  file: {},
  lastModifiedDateTime: new Date().toISOString(),
};
const linearIssue = { id: 'a-1', identifier: 'ENG-7', title: 'Ship it' };
const account = { Id: '001000000000001', Name: 'Acme', Type: 'Account' };

const SAMPLES: Record<string, Sample> = {
  google_drive: {
    at: 'google',
    data: () => ({ files: [{ id: 'f1', name: 'Budget' }] }),
    title: 'Budget',
  },
  onedrive: { at: 'microsoft', data: () => ({ value: [file] }), title: 'Notes.docx' },
  notion: { at: 'notion', data: () => ({ results: [page] }), title: 'Plan' },
  google_calendar: {
    at: 'google',
    data: () => ({ items: [{ id: 'e1', summary: 'Demo' }] }),
    title: 'Demo',
  },
  outlook_calendar: {
    at: 'microsoft',
    data: () => ({ value: [{ id: 'AA=', subject: 'Review' }] }),
    title: 'Review',
  },
  jira: { at: 'jira', data: jira, title: 'APP-1 Fix it' },
  linear: {
    at: 'linear',
    data: () => ({
      data: { issues: { nodes: [linearIssue], pageInfo: { hasNextPage: false } } },
    }),
    title: 'ENG-7 Ship it',
  },
  github: { at: 'github', data: github, extra: { scope: '' }, title: 'A bug' },
  salesforce: {
    at: 'salesforce',
    data: () => ({ records: [account] }),
    extra: { instance_url: 'https://acme.my.salesforce.com' },
    title: 'Acme',
  },
  hubspot: { at: 'hubspot', data: hubspot, title: 'Renewal' },
};

let t: OpenTestDb;
let signIn: SignIn;
let connectors: Connectors;
let server: ReturnType<typeof loggedApp>;
let org: string;
let admin: Caller;
let ada: Caller;
let bo: Caller;

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
  const env = {
    CONNECTORS_ENABLED: 'true',
    CONNECTOR_SECRETS_KEY: randomBytes(32).toString('base64'),
    CONNECTOR_RETURN_URL: 'https://lms.example.test/connections/return',
  };
  const { on } = await loadConnectors(env, () => {});
  connectors = on as Connectors;
  server = loggedApp({ db: t.db, authenticate: signIn.authenticate, connectors });
  org = await seedOrganisation(t.db);
  admin = await signIn.caller(org, 'admin');
  ada = await signIn.caller(org);
  bo = await signIn.caller(org);
});
afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});

const as = (caller: Caller) => ({ authorization: `Bearer ${caller.token}` });
const mine = async (by: Caller) =>
  (await request(server.app).get('/me/connectors').set(as(by)).expect(200)).body.items;
const titles = async ({ userId }: Caller) =>
  (await readableRecords(t.db, { organisationId: org, userId, limit: 10 })).map((r) => r.title);

describe('every connector the LMS has', () => {
  it('has a sample here', () => {
    const known = connectors.personal?.providers.map(({ id }) => id);
    expect(known).toEqual(Object.keys(SAMPLES));
  });

  it.each(Object.entries(SAMPLES))('%s goes from the admin to one learner', async (id, sample) => {
    const fake = await startFakeAccounts(sample.at);
    try {
      Object.assign(fake, { data: sample.data, extra: sample.extra ?? {} });
      fake.person = () => ({ user_id: 101 });
      const app = `/admin/connector-apps/${id}`;
      const one = `/me/connectors/${id}`;

      expect(await mine(ada)).toEqual([]);
      await request(server.app).put(app).set(as(admin)).send(fake.app).expect(204);
      expect(await mine(ada)).toMatchObject([{ provider: id, status: 'not_connected' }]);

      const begun = await request(server.app).post(`${one}/sign-in`).set(as(ada)).expect(200);
      const back = fake.approve(begun.body.url, 'ada');
      await request(server.app).post('/me/connectors/finish').set(as(ada)).send(back).expect(200);
      await syncDue(t.db, connectors, logTo(server.logger));

      expect(await mine(ada)).toMatchObject([{ provider: id, status: 'connected', records: 1 }]);
      expect(await titles(ada)).toEqual([sample.title]);
      expect(await mine(bo)).toMatchObject([{ provider: id, status: 'not_connected' }]);
      expect(await titles(bo)).toEqual([]);

      await request(server.app).delete(one).set(as(ada)).expect(204);
      expect(await titles(ada)).toEqual([]);
      await request(server.app).delete(app).set(as(admin)).expect(204);
    } finally {
      await fake.close();
    }
  });
});
