// @vitest-environment node
import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aCoach,
  aCourse,
  anOtherCourse,
  aPackageCourse,
  aRoleplay,
  aToolCourse,
  aVideo,
  COURSE_ID,
} from '../../../../../../test/courses';
import {
  createCourse,
  fetchCourse,
  setCoursePublished,
  updateCourse,
} from '../../../../../_api/courses';
import { EMPTY_FORM } from '../../_form/course-form';
import { FIELD_ERRORS } from '../../_form/form-copy';
import { addCourse, addToolCourse, changeCourse, publishCourse } from '../change';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../_api/courses', () => ({
  createCourse: vi.fn(),
  fetchCourse: vi.fn(),
  setCoursePublished: vi.fn(),
  updateCourse: vi.fn(),
}));

const VALUES = { ...EMPTY_FORM, title: 'Price talk', url: 'https://learn.example.org/p' };
const VIDEO = { ...VALUES, kind: 'video' as const, url: 'https://media.example.org/a.mp4' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchCourse).mockResolvedValue({ ok: true, data: aCourse() });
});

describe('adding a course that opens an outside tool', () => {
  const TOOL_ID = '3f0a6f52-8a43-4c1c-9d0f-5d8c1b0f7a11';
  const refuse = (paths: string[]) =>
    vi.mocked(createCourse).mockResolvedValue({ ok: false, kind: 'invalid', paths });

  it('creates it with the tool, whatever address the form held', async () => {
    vi.mocked(createCourse).mockResolvedValue({ ok: true, data: aToolCourse() });
    expect(await addToolCourse(VALUES, TOOL_ID)).toEqual({ kind: 'saved', id: aToolCourse().id });
    expect(createCourse).toHaveBeenCalledWith({
      title: 'Price talk',
      description: null,
      category: null,
      content: { kind: 'lti', toolId: TOOL_ID },
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/courses');
  });

  it('sends nothing without a name or a tool', async () => {
    const unnamed = await addToolCourse({ ...VALUES, title: ' ' }, TOOL_ID);
    expect(unnamed).toEqual({ kind: 'invalid', errors: { title: FIELD_ERRORS.titleNeeded } });
    for (const tool of [null, 'coach', '../me']) {
      expect(await addToolCourse(VALUES, tool)).toEqual({ kind: 'failed', requestId: null });
    }
    expect(createCourse).not.toHaveBeenCalled();
  });

  it('tells a tool that is gone from a field that is wrong', async () => {
    refuse(['content.toolId']);
    expect(await addToolCourse(VALUES, TOOL_ID)).toEqual({ kind: 'conflict' });
    refuse(['body.title']);
    expect(await addToolCourse(VALUES, TOOL_ID)).toEqual({
      kind: 'invalid',
      errors: { title: FIELD_ERRORS.title },
    });
  });
});

describe('adding a course', () => {
  it('creates it as the form says and goes to it', async () => {
    vi.mocked(createCourse).mockResolvedValue({ ok: true, data: aCourse() });
    expect(await addCourse(VALUES)).toEqual({ kind: 'saved', id: COURSE_ID });
    expect(createCourse).toHaveBeenCalledWith({
      title: 'Price talk',
      description: null,
      category: null,
      content: { kind: 'link', url: 'https://learn.example.org/p', completionRule: 'on_confirm' },
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/courses');
  });

  it('checks the form again on the server and sends nothing when it is wrong', async () => {
    expect(await addCourse({ ...VALUES, url: 'javascript:alert(1)' })).toEqual({
      kind: 'invalid',
      errors: { url: FIELD_ERRORS.url },
    });
    expect(createCourse).not.toHaveBeenCalled();
  });

  it('saves a course that has nothing to open yet', async () => {
    vi.mocked(createCourse).mockResolvedValue({ ok: true, data: aCourse({ content: null }) });
    expect(await addCourse({ ...VALUES, url: '' })).toEqual({ kind: 'saved', id: COURSE_ID });
    expect(createCourse).toHaveBeenCalledWith({
      title: 'Price talk',
      description: null,
      category: null,
    });
  });

  it('refuses input that is not the form', async () => {
    expect(await addCourse({ title: 'x' })).toEqual({ kind: 'failed', requestId: null });
    expect(await addCourse({ ...VALUES, extra: 1 })).toMatchObject({ kind: 'failed' });
  });

  it('puts the API refusals on the fields they name', async () => {
    vi.mocked(createCourse).mockResolvedValue({
      ok: false,
      kind: 'invalid',
      paths: ['body.title'],
    });
    expect(await addCourse(VALUES)).toEqual({
      kind: 'invalid',
      errors: { title: FIELD_ERRORS.title },
    });
  });

  it('says a role taken away is a refusal, and no answer may have saved it', async () => {
    vi.mocked(createCourse).mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    expect(await addCourse(VALUES)).toEqual({ kind: 'forbidden' });
    vi.mocked(createCourse).mockResolvedValueOnce({
      ok: false,
      kind: 'unavailable',
      reason: 'network',
    });
    expect(await addCourse(VALUES)).toEqual({ kind: 'unreachable' });
  });
});

describe('changing a course', () => {
  it('sends the title, description and content as a whole', async () => {
    vi.mocked(updateCourse).mockResolvedValue({ ok: true, data: aCourse() });
    await changeCourse(COURSE_ID, { values: VALUES, rules: {} });
    expect(updateCourse).toHaveBeenCalledWith(COURSE_ID, {
      title: 'Price talk',
      description: null,
      category: null,
      content: { kind: 'link', url: 'https://learn.example.org/p', completionRule: 'on_confirm' },
    });
  });

  it('asks for the length of a published video before sending', async () => {
    expect(await changeCourse(COURSE_ID, { values: VIDEO, rules: { needsLength: true } })).toEqual({
      kind: 'invalid',
      errors: { length: FIELD_ERRORS.lengthNeeded },
    });
    expect(updateCourse).not.toHaveBeenCalled();
  });

  it('says a refused change is a conflict, and a removed course is gone', async () => {
    vi.mocked(updateCourse).mockResolvedValueOnce({ ok: false, kind: 'conflict' });
    expect(await changeCourse(COURSE_ID, { values: VALUES, rules: {} })).toEqual({
      kind: 'conflict',
    });
    vi.mocked(updateCourse).mockResolvedValueOnce({ ok: false, kind: 'not_found' });
    expect(await changeCourse(COURSE_ID, { values: VALUES, rules: {} })).toEqual({
      kind: 'gone',
    });
  });

  it('refuses an id that is not one', async () => {
    expect(await changeCourse('../x', { values: VALUES, rules: {} })).toMatchObject({
      kind: 'failed',
    });
  });
});

describe('a form opened before the course became something else', () => {
  it.each([
    ['a coach', aCoach()],
    ['an outside tool', aToolCourse()],
    ['a roleplay', aRoleplay()],
    ['a package', aPackageCourse('scorm')],
    ['a type it does not know', anOtherCourse()],
  ])('does not turn %s back into a link', async (_name, course) => {
    vi.mocked(fetchCourse).mockResolvedValue({ ok: true, data: course });
    const saved = await changeCourse(COURSE_ID, { values: VALUES, rules: {} });
    expect(saved).toEqual({ kind: 'conflict' });
    expect(updateCourse).not.toHaveBeenCalled();
  });

  it('sends nothing when it cannot tell what the course is now', async () => {
    vi.mocked(fetchCourse).mockResolvedValue({ ok: false, kind: 'not_found' });
    const saved = await changeCourse(COURSE_ID, { values: VALUES, rules: {} });
    expect(saved).toEqual({ kind: 'gone' });
    expect(updateCourse).not.toHaveBeenCalled();
  });

  it('still changes the name, which leaves the content alone', async () => {
    vi.mocked(updateCourse).mockResolvedValue({ ok: true, data: aCoach() });
    await changeCourse(COURSE_ID, { values: VALUES, rules: { contentFixed: true } });
    expect(updateCourse).toHaveBeenCalledWith(COURSE_ID, {
      title: 'Price talk',
      description: null,
      category: null,
      content: undefined,
    });
  });
});

// The form makes a link or a video: any other kind would be sent on as a video.
describe('a kind the form cannot make', () => {
  it.each(['coach', 'roleplay', 'lti'])('is not added as a %s', async (kind) => {
    expect(await addCourse({ ...VIDEO, kind })).toEqual({ kind: 'failed', requestId: null });
    expect(createCourse).not.toHaveBeenCalled();
  });

  it.each(['coach', 'roleplay', 'lti'])('does not change a course as a %s', async (kind) => {
    const values = { ...VIDEO, kind };
    expect(await changeCourse(COURSE_ID, { values, rules: {} })).toMatchObject({ kind: 'failed' });
    expect(updateCourse).not.toHaveBeenCalled();
  });
});

describe('publishing', () => {
  it('publishes and answers where the course stands now', async () => {
    vi.mocked(setCoursePublished).mockResolvedValue({ ok: true, data: aVideo() });
    expect(await publishCourse(COURSE_ID, true)).toEqual({ kind: 'done', state: 'published' });
    expect(setCoursePublished).toHaveBeenCalledWith(COURSE_ID, true);
  });

  it('says a course that cannot be opened yet was refused', async () => {
    vi.mocked(setCoursePublished).mockResolvedValue({ ok: false, kind: 'conflict' });
    expect(await publishCourse(COURSE_ID, true)).toEqual({ kind: 'conflict' });
  });

  it('refuses anything but yes or no', async () => {
    expect(await publishCourse(COURSE_ID, 'yes')).toMatchObject({ kind: 'failed' });
    expect(setCoursePublished).not.toHaveBeenCalled();
  });
});
