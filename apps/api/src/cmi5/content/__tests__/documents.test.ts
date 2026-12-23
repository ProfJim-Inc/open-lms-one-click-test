import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openPlayerWorld,
  type PlayerWorld,
  SETTINGS,
} from '../../../scorm/__tests__/player-world.js';
import { type Au, seat, start } from '../../__tests__/cmi5-world.js';

let w: PlayerWorld;
beforeAll(async () => {
  w = await openPlayerWorld();
});
afterAll(() => w.close());

const STATE = 'activities/state';
const PROFILE = 'agents/profile';
const PREFERENCES = 'cmi5LearnerPreferences';
const asText = { 'content-type': 'text/plain' };

const bookmark = (au: Au, body: string) =>
  au.send('put', STATE, { query: au.state('bookmark'), body, headers: asText });

describe('the State API', () => {
  it('keeps what content puts, as it was sent, from one launch to the next', async () => {
    const at = await seat(w);
    const au = await start(w, at);
    expect((await bookmark(au, 'page 3 \u00e9')).status).toBe(204);
    const later = await start(w, at);
    const read = await later.send('get', STATE, { query: later.state('bookmark') });
    expect(read.text).toBe('page 3 \u00e9');
    expect(read.headers['content-type']).toMatch(/^text\/plain/);
    expect(read.headers.etag).toMatch(/^"[0-9a-f]{40}"$/);
    const names = await later.send('get', STATE, { query: later.state() });
    expect(names.body).toEqual(['LMS.LaunchData', 'bookmark']);
    const since = new Date(Date.now() + 60_000).toISOString();
    const none = await later.send('get', STATE, { query: { ...later.state(), since } });
    expect(none.body).toEqual([]);
    expect((await later.send('delete', STATE, { query: later.state('bookmark') })).status).toBe(
      204,
    );
    expect((await later.send('get', STATE, { query: later.state('bookmark') })).status).toBe(404);
  });

  it('puts the fields of a POST over those that are there', async () => {
    const au = await start(w, await seat(w));
    const query = au.state('progress');
    await au.send('post', STATE, { query, body: { page: 1, sound: true } });
    expect((await au.send('post', STATE, { query, body: { page: 2 } })).status).toBe(204);
    expect((await au.send('get', STATE, { query })).body).toEqual({ page: 2, sound: true });
    await bookmark(au, 'text');
    const onText = await au.send('post', STATE, { query: au.state('bookmark'), body: { page: 1 } });
    expect(onText.status).toBe(400);
  });

  it('writes over a document only as it was seen, when content asks for that', async () => {
    const au = await start(w, await seat(w));
    const query = au.state('bookmark');
    await bookmark(au, 'one');
    const { etag } = (await au.send('get', STATE, { query })).headers;
    const seen = { query, body: 'two', headers: { ...asText, 'if-match': etag } };
    expect((await au.send('put', STATE, seen)).status).toBe(204);
    expect((await au.send('put', STATE, seen)).status).toBe(412);
    const fresh = { query, body: 'three', headers: { ...asText, 'if-none-match': '*' } };
    expect((await au.send('put', STATE, fresh)).status).toBe(412);
  });

  it('refuses what is over the limit for one attempt, and keeps what was there', async () => {
    const au = await start(w, await seat(w));
    await bookmark(au, 'one');
    expect((await bookmark(au, 'x'.repeat(SETTINGS.maxStateBytes))).status).toBe(413);
    const read = await au.send('get', STATE, { query: au.state('bookmark') });
    expect(read.text).toBe('one');
  });

  it('refuses the launch data, another learner, activity or registration, and a bad query', async () => {
    const [au, other] = [await start(w, await seat(w)), await start(w, await seat(w))];
    const launchData = await au.send('put', STATE, { query: au.state('LMS.LaunchData'), body: {} });
    expect(launchData.status).toBe(403);
    const query = au.state('bookmark');
    for (const name of ['agent', 'activityId', 'registration']) {
      const wrong = { ...query, [name]: other.state()[name] };
      expect((await au.send('get', STATE, { query: wrong })).status).toBe(403);
    }
    expect((await au.send('get', STATE, { query: { ...query, agent: '{' } })).status).toBe(400);
    expect((await au.send('put', STATE, { query: au.state(), body: {} })).status).toBe(400);
    expect((await au.send('patch', STATE, { query, body: {} })).status).toBe(403);
  });
});

describe('the Agent Profile API', () => {
  it('keeps the learner’s preferences from one course to another', async () => {
    const at = await seat(w);
    const au = await start(w, at);
    const query = au.profile(PREFERENCES);
    expect((await au.send('get', PROFILE, { query })).status).toBe(404);
    const body = { languagePreference: 'en-GB,fr', audioPreference: 'off' };
    expect((await au.send('put', PROFILE, { query, body })).status).toBe(204);

    const elsewhere = await seat(w);
    const admin = await w.actor(['admin']);
    await admin.call('put', `/courses/${elsewhere.courseId}/enrolments/${at.learner.id}`);
    const next = await start(w, { ...elsewhere, learner: at.learner });
    const read = await next.send('get', PROFILE, { query: next.profile(PREFERENCES) });
    expect(read.body).toEqual(body);

    const blind = await next.send('put', PROFILE, { query, body });
    expect(blind.status).toBe(409);
    const headers = { 'if-match': read.headers.etag };
    expect((await next.send('put', PROFILE, { query, body, headers })).status).toBe(204);
    expect((await next.send('delete', PROFILE, { query })).status).toBe(204);
  });

  it('refuses preferences that other content could not read', async () => {
    const au = await start(w, await seat(w));
    const query = au.profile(PREFERENCES);
    const body = { languagePreference: 'en', audioPreference: 'loud' };
    expect((await au.send('put', PROFILE, { query, body })).status).toBe(400);
    expect(
      (await au.send('post', PROFILE, { query, body: { audioPreference: 'on' } })).status,
    ).toBe(400);
  });
});
