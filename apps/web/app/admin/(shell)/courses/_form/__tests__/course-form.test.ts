import { describe, expect, it } from 'vitest';
import {
  aCoach,
  aCourse,
  anOtherCourse,
  anUploadedVideo,
  aPackageCourse,
  aRoleplay,
  aToolCourse,
  aVideo,
} from '../../../../../../test/courses';
import {
  checkForm,
  EMPTY_FORM,
  errorsOfPaths,
  rulesOf,
  valuesOf,
  type FormValues,
} from '../course-form';
import { FIELD_ERRORS } from '../form-copy';
import { lengthOf } from '../length';

const LINK: FormValues = {
  ...EMPTY_FORM,
  title: '  Handling price objections ',
  url: 'https://learn.example.org/price',
};
const VIDEO: FormValues = { ...LINK, kind: 'video', url: 'https://media.example.org/a.mp4' };

describe('a course of a type the form cannot make', () => {
  it.each([
    ['a SCORM package', aPackageCourse('scorm')],
    ['a cmi5 package', aPackageCourse('cmi5')],
    ['a coach', aCoach()],
    ['an outside tool', aToolCourse()],
    ['a roleplay', aRoleplay()],
    ['a type it does not know', anOtherCourse()],
  ])('sends no content for %s, so what it opens stays', (_name, course) => {
    const { title, description, category } = course;
    expect(checkForm(valuesOf(course), rulesOf(course))).toEqual({
      ok: true,
      body: { title, description, category, content: undefined },
    });
  });

  it('is told apart from an empty one and one with an address', () => {
    expect(rulesOf(aCourse({ content: null })).contentFixed).toBe(false);
    expect(rulesOf(aVideo()).contentFixed).toBe(false);
  });
});

describe('the length of a video', () => {
  it('is minutes and seconds in seconds, or none when both are empty', () => {
    expect(lengthOf('12', '34')).toEqual({ ok: true, seconds: 754 });
    expect(lengthOf('', '45')).toEqual({ ok: true, seconds: 45 });
    expect(lengthOf(' ', '')).toEqual({ ok: true, seconds: null });
  });

  it('refuses what is not whole minutes and seconds', () => {
    expect(lengthOf('1.5', '')).toEqual({ ok: false });
    expect(lengthOf('1', '60')).toEqual({ ok: false });
    expect(lengthOf('-1', '')).toEqual({ ok: false });
  });
});

describe('the course form as the API body', () => {
  it('sends a link that completes when the learner confirms, by default', () => {
    expect(checkForm(LINK)).toEqual({
      ok: true,
      body: {
        title: 'Handling price objections',
        description: null,
        category: null,
        content: {
          kind: 'link',
          url: 'https://learn.example.org/price',
          completionRule: 'on_confirm',
        },
      },
    });
  });

  it('sends a video with its length and share, or no length for a draft', () => {
    const withLength = checkForm({ ...VIDEO, minutes: '12', seconds: '0', percent: '80' });
    expect(withLength).toMatchObject({
      ok: true,
      body: { content: { kind: 'video', durationSeconds: 720, completionPercent: 80 } },
    });
    expect(checkForm(VIDEO)).toMatchObject({
      ok: true,
      body: { content: { durationSeconds: null } },
    });
  });

  it('names each field the API would refuse, once', () => {
    const result = checkForm({ ...VIDEO, title: ' ', url: 'ftp://x', percent: '101' });
    expect(result).toEqual({
      ok: false,
      errors: {
        title: FIELD_ERRORS.titleNeeded,
        url: FIELD_ERRORS.url,
        percent: FIELD_ERRORS.percent,
      },
    });
  });

  it.each([
    ['nothing', '', 'Give the course a name.'],
    ['only spaces', '   ', 'Give the course a name.'],
    ['too much', 'x'.repeat(201), FIELD_ERRORS.title],
    ['two lines', 'Price\ntalk', FIELD_ERRORS.title],
  ])('says what is wrong with a name of %s', (_, title, error) => {
    expect(checkForm({ ...LINK, title })).toEqual({ ok: false, errors: { title: error } });
  });

  it('refuses an address with a name and password in it', () => {
    expect(checkForm({ ...LINK, url: 'https://a:b@learn.example.org' })).toMatchObject({
      errors: { url: FIELD_ERRORS.url },
    });
  });

  it('refuses a mistyped length alongside the other fields', () => {
    expect(checkForm({ ...VIDEO, title: '', minutes: 'ten' })).toEqual({
      ok: false,
      errors: { title: FIELD_ERRORS.titleNeeded, length: FIELD_ERRORS.length },
    });
  });

  it('asks for the length when the video is published', () => {
    expect(checkForm(VIDEO, { needsLength: true })).toEqual({
      ok: false,
      errors: { length: FIELD_ERRORS.lengthNeeded },
    });
    expect(checkForm(LINK, { needsLength: true }).ok).toBe(true);
  });

  it('lets the title of a course without content be changed on its own', () => {
    const empty = { ...EMPTY_FORM, title: 'Old induction' };
    expect(checkForm(empty)).toMatchObject({ ok: false, errors: { url: FIELD_ERRORS.url } });
    const checked = checkForm(empty, { contentOptional: true });
    expect(checked).toMatchObject({ ok: true, body: { title: 'Old induction' } });
    expect(checked.ok && checked.body.content).toBeUndefined();
  });

  it('keeps an uploaded file by naming no address, with no length to type', () => {
    const course = anUploadedVideo();
    const values = { ...valuesOf(course), percent: '75' };
    const checked = checkForm(values, rulesOf(course));
    expect(checked.ok && checked.body.content).toEqual({
      kind: 'video',
      durationSeconds: null,
      completionPercent: 75,
    });
    expect(checkForm({ ...values, percent: 'most' }, rulesOf(course))).toEqual({
      ok: false,
      errors: { percent: FIELD_ERRORS.percent },
    });
  });

  it('replaces an uploaded file with an address, which then needs its own length', () => {
    const course = anUploadedVideo();
    const values = { ...valuesOf(course), url: 'https://media.example.org/new.mp4' };
    expect(checkForm(values, rulesOf(course))).toEqual({
      ok: false,
      errors: { length: FIELD_ERRORS.lengthNeeded },
    });
    expect(checkForm({ ...values, minutes: '2' }, rulesOf(course))).toMatchObject({
      ok: true,
      body: { content: { url: 'https://media.example.org/new.mp4', durationSeconds: 120 } },
    });
  });

  it('never takes an empty address for a kept file when the course has none', () => {
    expect(checkForm({ ...VIDEO, url: '' }, rulesOf(aVideo()))).toMatchObject({
      ok: false,
      errors: { url: FIELD_ERRORS.url },
    });
  });

  it('puts the API refusals on the fields they name', () => {
    expect(
      errorsOfPaths(['body.content.url', 'body.title', 'body.content.durationSeconds']),
    ).toEqual({
      url: FIELD_ERRORS.url,
      title: FIELD_ERRORS.title,
      length: FIELD_ERRORS.length,
    });
  });
});

describe('a course in the form, to change it', () => {
  it('fills in a link', () => {
    expect(valuesOf(aCourse())).toMatchObject({
      kind: 'link',
      url: 'https://learn.example.org/price',
      completionRule: 'on_confirm',
    });
  });

  it('fills in a video, its length in minutes and seconds', () => {
    expect(valuesOf(aVideo())).toMatchObject({
      kind: 'video',
      minutes: '12',
      seconds: '34',
      percent: '90',
    });
  });

  it('starts a course with no content as an empty link', () => {
    expect(valuesOf(aCourse({ content: null, description: null }))).toMatchObject({
      kind: 'link',
      url: '',
      description: '',
    });
  });
});
