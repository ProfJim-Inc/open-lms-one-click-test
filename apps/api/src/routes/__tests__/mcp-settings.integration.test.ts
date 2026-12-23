import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { openWorld, type World } from '../../__tests__/world.js';

const path = '/admin/mcp';
const connection = '/me/mcp-connection';
const url = 'https://learn.example.test/mcp';
const initial = { enabled: true, chatgpt: true, claude: true, version: 0 };
const on = { serverEnabled: true, url };
describe('MCP controls', () => {
  let world: World;
  beforeAll(async () => {
    world = await openWorld({ mcp: true });
  });
  afterAll(async () => world.close());

  it('requires platform.manage for both operations', async () => {
    await request(world.server).get(path).expect(401);
    for (const caller of [await world.actor(), await world.actor(['admin'])]) {
      expect((await caller.call('get', path)).status).toBe(403);
      expect((await caller.call('patch', path, initial)).status).toBe(403);
    }
  });
  it('rejects changing the server switch or the target organization', async () => {
    const admin = await world.actor(['it_admin']);
    for (const change of [
      { serverEnabled: false },
      { organisationId: world.otherOrg },
      { version: 0.5 },
    ]) {
      expect((await admin.call('patch', path, { ...initial, ...change })).status).toBe(400);
    }
  });
  it('preserves preferences, isolates organizations and refuses stale writes', async () => {
    const admin = await world.actor(['it_admin']);
    const other = await world.actor(['it_admin'], world.otherOrg);
    const learner = await world.actor();
    const read = async () => (await learner.call('get', connection)).body;
    expect((await admin.call('get', path)).body).toEqual({ ...initial, ...on });
    expect((await admin.call('patch', path, initial)).body).toEqual({ ...initial, ...on });
    expect(await read()).toEqual({ enabled: true, url, providers: ['claude', 'chatgpt'] });
    const disabled = { ...initial, enabled: false, claude: false };
    const saved = await admin.call('patch', path, disabled);
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ ...disabled, ...on, version: 1 });
    expect((await admin.call('patch', path, { ...disabled, version: 1 })).body).toEqual(saved.body);
    expect((await admin.call('patch', path, initial)).status).toBe(409);
    expect((await other.call('get', path)).body).toEqual({ ...initial, ...on });
    expect(await read()).toEqual({ enabled: false, url: null, providers: [] });
    const peer = await world.actor([], world.otherOrg);
    expect((await peer.call('get', connection)).body).toEqual({
      enabled: true,
      url,
      providers: ['claude', 'chatgpt'],
    });
    const second = await world.actor(['it_admin']);
    expect((await second.call('get', path)).body).toEqual(saved.body);
    const enabled = await second.call('patch', path, { ...disabled, enabled: true, version: 1 });
    expect(enabled.body).toEqual({ ...initial, ...on, claude: false, version: 2 });
    expect(await read()).toEqual({ enabled: true, url, providers: ['chatgpt'] });
    await admin.call('patch', path, { ...initial, version: 2, claude: false, chatgpt: false });
    expect(await read()).toEqual({ enabled: false, url: null, providers: [] });
    await admin.call('patch', path, { ...initial, version: 3, chatgpt: false });
    expect(await read()).toEqual({ enabled: true, url, providers: ['claude'] });
  });
  it('keeps an unavailable installation locked even for IT admins', async () => {
    const off = await openWorld();
    try {
      const admin = await off.actor(['it_admin']);
      expect((await admin.call('get', path)).body).toMatchObject({
        serverEnabled: false,
        url: null,
      });
      expect((await admin.call('patch', path, initial)).status).toBe(403);
      expect((await admin.call('get', connection)).body).toEqual({
        enabled: false,
        url: null,
        providers: [],
      });
    } finally {
      await off.close();
    }
  });
});
