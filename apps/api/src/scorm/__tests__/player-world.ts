import { type Express } from 'express';
import request from 'supertest';
import { LaunchResponse, ScormPackage } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { type AppOptions } from '../../app.js';
import { type Actor, openWorld, type World } from '../../__tests__/world.js';
import { type LogEntry } from '../../http/request-context.js';
import { memoryStore, type MemoryStore } from '../../storage/memory-store.js';
import { createContentApp } from '../content/app.js';
import { loadPlayerScript } from '../content/player-script.js';
import { manifest12, validEntries } from '../package/__tests__/packages.js';
import { buildZip, type ZipEntrySpec } from '../package/__tests__/zip-builder.js';

export const SETTINGS = {
  origin: 'https://content.example.test',
  webOrigin: 'https://lms.example.org',
  maxStateBytes: 20_000,
};

export interface PlayerWorld extends World {
  content: Express;
  store: MemoryStore;
  /** What the content origin logged. */
  contentLog: LogEntry[];
  author: Actor;
}

export async function openPlayerWorld(
  settings = SETTINGS,
  lti?: AppOptions['lti'],
): Promise<PlayerWorld> {
  const store = memoryStore();
  const world = await openWorld({ scorm: { store, settings }, lti });
  const contentLog: LogEntry[] = [];
  const content = createContentApp({
    db: world.db,
    store,
    settings,
    player: await loadPlayerScript(),
    log: (entry) => void contentLog.push(entry),
  });
  return { ...world, content, store, contentLog, author: await world.actor(['author']) };
}

/** The valid package, with files of its own on top. */
export const packageZip = (extra: ZipEntrySpec[] = [], manifest = manifest12()): Buffer =>
  buildZip([{ name: 'imsmanifest.xml', data: manifest }, ...validEntries().slice(1), ...extra]);

export async function newCourse(w: PlayerWorld): Promise<string> {
  const res = await w.author.call('post', '/courses', { title: 'Fire safety' });
  return (res.body as { id: string }).id;
}

export async function upload(w: PlayerWorld, courseId: string, zip = packageZip()) {
  const res = await w.author.upload(`/courses/${courseId}/scorm-package`, zip);
  return ScormPackage.parse(res.body);
}

/** A published SCORM course with one enrolled learner. */
export async function playable(w: PlayerWorld, zip = packageZip()) {
  const courseId = await newCourse(w);
  await upload(w, courseId, zip);
  await w.author.call('post', `/courses/${courseId}/publish`);
  const learner = await w.actor();
  await w.db
    .insert(schema.enrolments)
    .values({ organisationId: w.org, userId: learner.id, courseId });
  return { courseId, learner };
}

export interface Played {
  attemptId: string;
  /** The launch's path on the content origin: `/s/<token>/`. */
  path: string;
  host: string;
  /** Which opening of the page this is; `sessionOf` opens the next. */
  page: number;
}

export async function play(at: { courseId: string; learner: Actor }): Promise<Played> {
  const res = await at.learner.call('post', `/me/courses/${at.courseId}/launch`);
  const launched = LaunchResponse.parse(res.body);
  const url = new URL(launched.scorm?.playerUrl ?? '');
  return { attemptId: launched.attempt.attemptId, path: url.pathname, host: url.hostname, page: 0 };
}

type Values = Record<string, string>;

export const commit = (
  w: PlayerWorld,
  { path, host, page }: Played,
  from: number,
  values: Values,
  end = 'commit',
) =>
  request(w.content)
    .post(`${path}commit`)
    .set('host', host)
    .send({
      page,
      from,
      end,
      calls: Object.entries(values).map(([element, value]) => ({ element, value })),
    });

/** Opens the launch's page, as a browser does when it loads or loads again. */
export async function sessionOf(w: PlayerWorld, played: Played) {
  const res = await request(w.content).post(`${played.path}session`).set('host', played.host);
  played.page = (res.body as { page?: number }).page ?? played.page;
  return res;
}
