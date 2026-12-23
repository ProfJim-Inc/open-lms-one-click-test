import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CourseModules,
  ItemLaunchResponse,
  UploadedCmi5Item,
  UploadedScormItem,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import {
  COACH_ITEM,
  ROLEPLAY_ITEM,
  seedCourse,
  seedItem,
  seedModule,
  VIDEO_ITEM,
} from '@open-lms/db/testing';
import { type Actor } from '../../__tests__/world.js';
import { cmi5Zip } from '../../cmi5/__tests__/cmi5-world.js';
import {
  commit,
  openPlayerWorld,
  packageZip,
  type PlayerWorld,
  sessionOf,
} from '../../scorm/__tests__/player-world.js';

let w: PlayerWorld;
beforeAll(async () => {
  w = await openPlayerWorld();
});
afterAll(() => w.close());

/** A published course of a SCORM item and a cmi5 item, with one learner in it. */
async function packagedCourse() {
  const created = await w.author.call('post', '/courses', { title: 'Safety' });
  const { id: courseId } = created.body as { id: string };
  const modules = [{ title: 'Practice', items: [] }];
  const saved = await w.author.call('put', `/courses/${courseId}/modules`, {
    revision: 0,
    modules,
  });
  const [{ id: moduleId }] = CourseModules.parse(saved.body).modules;
  const add = (kind: string, zip: Buffer) =>
    w.author.upload(
      `/courses/${courseId}/modules/${moduleId}/${kind}-package`,
      zip,
      undefined,
      'post',
    );
  const scorm = UploadedScormItem.parse((await add('scorm', packageZip())).body);
  const cmi5 = UploadedCmi5Item.parse((await add('cmi5', cmi5Zip())).body);
  await w.author.call('post', `/courses/${courseId}/publish`);
  const learner = await w.actor();
  await w.db
    .insert(schema.enrolments)
    .values({ organisationId: w.org, userId: learner.id, courseId });
  return { courseId, learner, scormItem: scorm.itemId, cmi5Item: cmi5.itemId };
}

const launch = async (learner: Actor, courseId: string, itemId: string) =>
  ItemLaunchResponse.parse(
    (await learner.call('post', `/me/courses/${courseId}/items/${itemId}/launch`)).body,
  );

describe('a learner in a course with packages as items', () => {
  it('opens each with what its own kind needs', async () => {
    const { courseId, learner, scormItem, cmi5Item } = await packagedCourse();
    const scorm = await launch(learner, courseId, scormItem);
    expect(scorm).toMatchObject({
      item: { id: scormItem },
      content: { kind: 'scorm' },
      scorm: { scormVersion: '1.2' },
      cmi5: null,
    });
    const cmi5 = await launch(learner, courseId, cmi5Item);
    expect(cmi5).toMatchObject({ item: { id: cmi5Item }, content: { kind: 'cmi5' }, scorm: null });
    expect(cmi5.cmi5?.launchUrl).toContain('/cmi5/play/');
  });

  it('is half way once the SCORM one has reported that it is done', async () => {
    const { courseId, learner, scormItem } = await packagedCourse();
    const launched = await launch(learner, courseId, scormItem);
    const { pathname: path, hostname: host } = new URL(launched.scorm?.playerUrl ?? '');
    const played = { attemptId: launched.attempt.attemptId, path, host, page: 0 };
    expect((await sessionOf(w, played)).status).toBe(200);
    const values = { 'cmi.core.lesson_status': 'completed' };
    expect((await commit(w, played, 0, values)).status).toBe(200);

    const outline = await learner.call('get', `/me/courses/${courseId}/outline`);
    expect(outline.body).toMatchObject({
      itemCounts: { total: 2, completed: 1 },
      modules: [{ items: [{ id: scormItem, state: 'completed' }, { state: 'not_started' }] }],
    });
  });
});

describe('a course with one item, for every kind an item can be', () => {
  const { courses, enrolments, ITEM_KINDS } = schema;
  type Kind = (typeof ITEM_KINDS)[number];
  const VALUES: Record<Kind, object | Buffer> = {
    link: {},
    video: VIDEO_ITEM,
    coach: COACH_ITEM,
    roleplay: ROLEPLAY_ITEM,
    scorm: packageZip(),
    cmi5: cmi5Zip(),
  };

  async function courseOf(kind: Kind) {
    const nothing = { published: false, kind: null, contentUrl: null, completionRule: null };
    const courseId = await seedCourse(w.db, w.org, nothing);
    const module = await seedModule(w.db, { organisationId: w.org, courseId });
    const values = VALUES[kind];
    if (!Buffer.isBuffer(values)) {
      return { courseId, itemId: await seedItem(w.db, module, 0, values) };
    }
    const path = `/courses/${courseId}/modules/${module.id}/${kind}-package`;
    const res = await w.author.upload(path, values, undefined, 'post');
    return { courseId, itemId: (res.body as { itemId: string }).itemId };
  }

  it.each(ITEM_KINDS)('publishes a %s exactly when a learner can open it', async (kind) => {
    const { courseId, itemId } = await courseOf(kind);
    const learner = await w.actor();
    const enrolment = { organisationId: w.org, userId: learner.id, courseId };
    await w.db.insert(enrolments).values(enrolment);

    const published = (await w.author.call('post', `/courses/${courseId}/publish`)).status;
    // As if it had been published all the same.
    await w.db.update(courses).set({ published: true }).where(eq(courses.id, courseId));
    const path = `/me/courses/${courseId}/items/${itemId}/launch`;
    const opened = (await learner.call('post', path)).status;

    const canBeOpened = kind !== 'coach' && kind !== 'roleplay';
    expect([published, opened]).toEqual(canBeOpened ? [200, 200] : [409, 409]);
  });
});
