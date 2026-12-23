import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LINK_CONTENT, seedCourse, stored, unnamed } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { createCourse, updateCourse } from '../authoring.js';

const PICTURE = 'https://images.example.test/safety.webp';
const LONGEST = 2048;

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const draft = { title: 'Draft', description: null, content: null };
const thumbnailOf = async (id: string) => (await stored.course(t.db, id)).thumbnailUrl;

describe('the thumbnail of a new course', () => {
  it('is missing unless one is given', async () => {
    const course = await createCourse(t.db, unnamed(org), draft);
    expect(course.thumbnailUrl).toBeNull();
  });

  it('is stored when one is given', async () => {
    const course = await createCourse(t.db, unnamed(org), {
      ...draft,
      thumbnailUrl: PICTURE,
    });
    expect(course.thumbnailUrl).toBe(PICTURE);
  });
});

describe('changing the thumbnail of a course', () => {
  it('sets one and leaves the rest of the course as it was', async () => {
    const id = await seedCourse(t.db, org, { title: 'Kept' });

    const result = await updateCourse(t.db, unnamed(org), id, { thumbnailUrl: PICTURE });

    expect(result).toMatchObject({
      status: 'updated',
      course: { ...LINK_CONTENT, title: 'Kept', published: true, thumbnailUrl: PICTURE },
    });
  });

  it('takes it away when set to nothing', async () => {
    const id = await seedCourse(t.db, org, { thumbnailUrl: PICTURE });
    await updateCourse(t.db, unnamed(org), id, { thumbnailUrl: null });
    expect(await thumbnailOf(id)).toBeNull();
  });

  it('keeps it when the change does not mention it', async () => {
    const id = await seedCourse(t.db, org, { thumbnailUrl: PICTURE });
    await updateCourse(t.db, unnamed(org), id, { title: 'Renamed' });
    expect(await thumbnailOf(id)).toBe(PICTURE);
  });
});

describe('what the table accepts as a thumbnail', () => {
  const add = (thumbnailUrl: string) => seedCourse(t.db, org, { thumbnailUrl });

  it.each([
    ['an https address', PICTURE],
    ['an http address', 'http://images.example.test/a.png'],
    ['an address as long as the API allows', PICTURE.padEnd(LONGEST, 'a')],
  ])('stores %s', async (_, address) => {
    expect(await sqlStateOf(add(address))).toBeUndefined();
  });

  it.each([
    ['a script address', 'javascript:alert(1)'],
    ['inline data', 'data:image/png;base64,AAAA'],
    ['an address over the limit', PICTURE.padEnd(LONGEST + 1, 'a')],
  ])('refuses %s', async (_, address) => {
    expect(await sqlStateOf(add(address))).toBe(SQLSTATE.check);
  });
});
