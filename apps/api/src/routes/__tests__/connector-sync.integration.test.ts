import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type PersonalProvider, type RecordConnector } from '@open-lms/connectors';
import { googleDriveProvider } from '@open-lms/connectors/providers';
import { startFakeGoogle, type FakeGoogle } from '@open-lms/connectors/testing';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { createApp } from '../../app.js';
import { loggedApp } from '../../__tests__/logged-app.js';
import { startSignIn, type Caller, type SignIn } from '../../__tests__/sign-in.js';
import { logTo } from '../../http/request-context.js';
import { secretBox } from '../../modules/connectors/secret-box.js';
import { type Connectors } from '../../modules/connectors/settings.js';
import { startConnectorSync, syncDue } from '../../modules/connectors/sync.js';

const MINE = '/me/connectors';
const DRIVE = `${MINE}/google_drive`;
const APPS = '/admin/connector-apps';
const RETURN_URL = 'https://lms.example.test/connections/return';
const installKey = randomBytes(32);
let t: OpenTestDb;
let signIn: SignIn;
let google: FakeGoogle;
let connectors: Connectors;
let server: ReturnType<typeof loggedApp>;
let org: string;
let admin: Caller;
let ada: Caller;

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
});
afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});
beforeEach(async () => {
  await t.db.delete(schema.connectorConnections);
  google = await startFakeGoogle();
  google.files.set('ada', [
    { id: 'f1', name: 'Secret plan', webViewLink: 'https://docs.google.com/document/d/f1/edit' },
    { id: 'f2', name: 'Secret notes', webViewLink: 'https://evil.example.test/f2' },
    { id: 'f3', name: 'Secret sheet' },
  ]);
  const personal = { returnUrl: RETURN_URL, providers: [googleDriveProvider()] };
  connectors = { box: secretBox(installKey), personal };
  server = loggedApp({ db: t.db, authenticate: signIn.authenticate, connectors });
  org = await seedOrganisation(t.db);
  admin = await signIn.caller(org, 'admin');
  ada = await signIn.caller(org);
  await saveApp().expect(204);
  return () => google.close();
});

const as = (caller: Caller) => ({ authorization: `Bearer ${caller.token}` });
const saveApp = (body: object = google.app, by = admin) =>
  request(server.app).put(`${APPS}/google_drive`).set(as(by)).send(body);
const start = (by: Caller) => request(server.app).post(`${DRIVE}/sign-in`).set(as(by));
const finish = (by: Caller, body: { state: string; code: string }) =>
  request(server.app).post(`${MINE}/finish`).set(as(by)).send(body);
const urlFor = async (by: Caller): Promise<string> => (await start(by).expect(200)).body.url;
const connect = async (by: Caller, account: string) =>
  finish(by, google.approve(await urlFor(by), account)).expect(200);
const disconnect = (by: Caller) => request(server.app).delete(DRIVE).set(as(by));
const mine = async (by: Caller) =>
  (await request(server.app).get(MINE).set(as(by)).expect(200)).body.items;
const sync = (using = connectors) => syncDue(t.db, using, logTo(server.logger));
const connections = () => t.db.select().from(schema.connectorConnections);
const again = () => request(server.app).post(`${DRIVE}/sync`).set(as(ada)).expect(202);
const records = () => t.db.select().from(schema.connectorRecords);
/** The same connectors, with another way to read. */
const reading = (records: RecordConnector['records']): Connectors => {
  const drive = googleDriveProvider();
  const open: PersonalProvider['open'] = (...given) => ({ ...drive.open(...given), records });
  return { ...connectors, personal: { returnUrl: RETURN_URL, providers: [{ ...drive, open }] } };
};

describe('a sync that goes wrong', () => {
  it('keeps the records and shows failed, then recovers when asked again', async () => {
    await connect(ada, 'ada');
    await sync();
    google.fail = { status: 403, body: { error: 'userRateLimitExceeded' } };
    await again();
    await sync();
    expect(await mine(ada)).toMatchObject([
      { status: 'failed', problem: 'unavailable', records: 3 },
    ]);
    google.fail = undefined;
    google.files.set('ada', [{ id: 'f1', name: 'Secret plan' }]);
    await again();
    await sync();
    expect(await mine(ada)).toMatchObject([{ status: 'connected', problem: null, records: 1 }]);
  });

  it('cannot save after a disconnect or a new sign-in', async () => {
    await connect(ada, 'ada');
    let act: () => PromiseLike<unknown> = () => disconnect(ada).expect(204);
    // Stands in for a person acting while the read is running.
    const during = reading(async function* () {
      yield { kind: 'doc', id: 'old', title: 'Read before', allowedPrincipals: [] };
      await act();
      act = () => Promise.resolve();
    });
    await sync(during);
    expect(await records()).toEqual([]);

    await connect(ada, 'ada');
    act = () => connect(ada, 'ada');
    await sync(during);
    // The new sign-in is read by itself afterwards, so what is held is from that read.
    expect(await records()).toHaveLength(1);
    const dropped = server.lines().filter((line) => String(line.msg).includes('sync dropped'));
    expect(dropped).toHaveLength(2);
  });

  it('is tried again when it cannot be saved, instead of waiting for the lease to end', async () => {
    await connect(ada, 'ada');
    await sync(
      reading(async function* () {
        // PostgreSQL has no room for this character.
        yield { kind: 'doc', id: '1', title: 'a\u0000b', allowedPrincipals: [] };
      }),
    );
    expect(await mine(ada)).toMatchObject([{ status: 'failed', problem: 'unavailable' }]);
    expect(await connections()).toMatchObject([{ syncClaim: null }]);
  });
});

describe('an install key that does not fit', () => {
  it('asks to connect again, and recovers within the hour if only one server lacked it', async () => {
    await connect(ada, 'ada');
    await sync({ ...connectors, box: secretBox(randomBytes(32)) });
    expect(await mine(ada)).toMatchObject([
      { status: 'needs_reconnecting', problem: 'key_unreadable' },
    ]);
    const [{ nextSyncAt }] = await connections();
    expect(Number(nextSyncAt)).toBeGreaterThan(Date.now());
    await t.db.update(schema.connectorConnections).set({ nextSyncAt: new Date(0) });
    await sync();
    expect(await mine(ada)).toMatchObject([{ status: 'connected', problem: null, records: 3 }]);
  });
});

describe('while connectors are off', () => {
  it('has no routes, and a bad setting shows in /ready', async () => {
    const readiness = { database: async () => true, storage: async () => true };
    const { authenticate } = signIn;
    const off = createApp({ db: t.db, authenticate, readiness, connectorsBroken: true });
    await request(off).get(MINE).set(as(ada)).expect(404);
    await request(off).get(APPS).set(as(admin)).expect(404);
    const ready = await request(off).get('/ready').expect(200);
    expect(ready.body.checks).toMatchObject({ connectors: false });
  });
});

describe('the timer', () => {
  it('picks up a new connection by itself, and stops when told', async () => {
    await connect(ada, 'ada');
    const stop = startConnectorSync(t.db, connectors, logTo(server.logger), 20);
    try {
      await expect
        .poll(() => mine(ada), { timeout: 10_000 })
        .toMatchObject([{ status: 'connected' }]);
    } finally {
      stop();
    }
    await again();
    const [{ lastSyncedAt }] = await connections();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect((await connections())[0]).toMatchObject({ lastSyncedAt });
  });
});
