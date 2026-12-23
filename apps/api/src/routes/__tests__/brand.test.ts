import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PICTURE_MAX_BYTES,
  Brand,
  BrandPicture,
  ErrorBody,
  PICTURE_TYPES,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { type Principal } from '../../auth/principal.js';
import { auditAbout, seedPrincipal } from '../../__tests__/people.js';
import { signedInAs, testApp } from '../../__tests__/test-app.js';
import { registerBrandRoutes } from '../brand.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9]);
const WEBP = Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1');
const bodyOf = (bytes: Buffer, contentType = 'image/png') => ({
  contentType,
  data: bytes.toString('base64'),
});
const NO_PICTURE = { look: null, logo: null, background: null };
const LOOK = {
  mainColor: '#7A1F2B',
  accentColor: '#C2410C',
};

let t: OpenTestDb;
let org: string;
let admin: Principal;
let learner: Principal;
let otherAdmin: Principal;

const as = (principal: Principal) =>
  request(testApp((api) => registerBrandRoutes(api, () => t.db), signedInAs(principal)).app);
const put = (principal: Principal, body: object) =>
  as(principal).put('/admin/brand/background').send(body);
const remove = (principal: Principal) => as(principal).delete('/admin/brand/background');
const brandOf = async (principal: Principal) =>
  Brand.parse((await as(principal).get('/me/brand')).body);
const pictureOf = (principal: Principal) => as(principal).get('/me/brand/background');

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  admin = await seedPrincipal(t, org, 'admin');
  learner = await seedPrincipal(t, org);
  otherAdmin = await seedPrincipal(t, await seedOrganisation(t.db), 'admin');
});
afterAll(() => t.close());

describe('the picture behind the learner screens', () => {
  it('is the theme’s own until an admin sets one', async () => {
    expect(await brandOf(learner)).toEqual(NO_PICTURE);
    expect((await pictureOf(learner)).status).toBe(404);
  });

  it('is read back by a learner exactly as the admin sent it', async () => {
    expect((await put(admin, bodyOf(PNG))).status).toBe(200);
    const brand = await brandOf(learner);
    const picture = BrandPicture.parse((await pictureOf(learner)).body);
    expect(picture).toEqual({ version: brand.background?.version, ...bodyOf(PNG) });
  });

  it('gets a new version each time it is replaced', async () => {
    const before = await brandOf(learner);
    await put(admin, bodyOf(WEBP, 'image/webp'));
    const after = await brandOf(learner);
    expect(after.background?.version).toBeDefined();
    expect(after).not.toEqual(before);
  });

  it('belongs to one organisation: another sees and changes only its own', async () => {
    const before = await brandOf(learner);
    expect(await brandOf(otherAdmin)).toEqual(NO_PICTURE);
    await put(otherAdmin, bodyOf(JPEG, 'image/jpeg'));
    await remove(otherAdmin);
    expect(await brandOf(learner)).toEqual(before);
  });

  it('goes back to the theme’s own when removed, and removing twice is fine', async () => {
    expect((await remove(admin)).body).toEqual(NO_PICTURE);
    expect((await remove(admin)).status).toBe(200);
    expect(await brandOf(learner)).toEqual(NO_PICTURE);
  });

  it('records who changed and removed it, and nothing for a removal that did nothing', async () => {
    const recorded = await auditAbout(t, org);
    expect(recorded.map(({ action, actorId }) => ({ action, actorId }))).toEqual([
      { action: 'brand.background_changed', actorId: admin.id },
      { action: 'brand.background_changed', actorId: admin.id },
      { action: 'brand.background_removed', actorId: admin.id },
    ]);
  });
});

describe('the logo', () => {
  it('is kept apart from the background', async () => {
    await as(admin).put('/admin/brand/logo').send(bodyOf(PNG));
    const brand = await brandOf(learner);
    expect(brand).toMatchObject({ background: null, logo: { version: expect.any(String) } });
    const picture = BrandPicture.parse((await as(learner).get('/me/brand/logo')).body);
    expect(picture.data).toBe(PNG.toString('base64'));
    expect((await as(admin).delete('/admin/brand/logo')).body).toEqual(NO_PICTURE);
  });

  it('is refused from a learner', async () => {
    expect((await as(learner).put('/admin/brand/logo').send(bodyOf(PNG))).status).toBe(403);
    expect((await as(learner).delete('/admin/brand/logo')).status).toBe(403);
  });
});

describe('the colors', () => {
  const putLook = (principal: Principal, body: object) =>
    as(principal).put('/admin/brand/look').send(body);

  it('are read back by everyone in the organisation, and by nobody else', async () => {
    expect((await putLook(admin, LOOK)).body).toEqual({ ...NO_PICTURE, look: LOOK });
    await putLook(admin, { ...LOOK, mainColor: '#1F2A37' });
    expect((await brandOf(learner)).look).toEqual({ ...LOOK, mainColor: '#1F2A37' });
    expect((await brandOf(otherAdmin)).look).toBeNull();
  });

  it('are refused from a learner, and when a color is not one', async () => {
    expect((await putLook(learner, LOOK)).status).toBe(403);
    expect((await putLook(admin, { ...LOOK, mainColor: 'red;}' })).status).toBe(400);
  });
});

describe('what is refused', () => {
  it('a learner who tries to change or remove it', async () => {
    expect((await put(learner, bodyOf(PNG))).status).toBe(403);
    expect((await remove(learner)).status).toBe(403);
  });

  it.each([
    ['a web page called a picture', bodyOf(Buffer.from('<script>alert(1)</script>'))],
    ['a JPEG called a PNG', bodyOf(JPEG)],
    ['an SVG, which can carry scripts', bodyOf(Buffer.from('<svg/>'), 'image/svg+xml')],
    ['text that is not base64', { contentType: 'image/png', data: '%%%' }],
    ['nothing', { contentType: 'image/png', data: '' }],
    ['a picture over the limit', bodyOf(Buffer.concat([PNG, Buffer.alloc(PICTURE_MAX_BYTES)]))],
  ])('%s', async (_what, body) => {
    const res = await put(admin, body);
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('validation_failed');
    expect((await brandOf(admin)).background).toBeNull();
  });

  it('nothing at exactly the limit', async () => {
    const full = Buffer.concat([PNG, Buffer.alloc(PICTURE_MAX_BYTES - PNG.length)]);
    expect((await put(admin, bodyOf(full))).status).toBe(200);
    await remove(admin);
  });
});

it('the database keeps the same types and limit as the contract', () => {
  expect(schema.PICTURE_CONTENT_TYPES).toEqual(PICTURE_TYPES);
  expect(schema.PICTURE_BYTES).toBe(PICTURE_MAX_BYTES);
});
