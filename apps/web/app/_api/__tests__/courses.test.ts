// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { aCourse, aLearner, anEnrolment, COURSE_ID, LEARNER_ID } from '../../../test/courses';
import {
  createCourse,
  enrolPerson,
  fetchCourse,
  fetchCourseLearners,
  fetchCourses,
  fetchReportCourses,
  removeEnrolment,
  setCoursePublished,
  updateCourse,
} from '../courses';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

function answering(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}
const session = (send: typeof fetch) => ({ token: 't', baseUrl: 'http://api.test', fetch: send });
const sent = (send: ReturnType<typeof answering>): [string, RequestInit] =>
  send.mock.calls[0] as unknown as [string, RequestInit];
const request = (send: ReturnType<typeof answering>) => {
  const [url, init] = sent(send);
  return [init.method, url];
};
const COURSE = aCourse();
const ONE = `http://api.test/courses/${COURSE_ID}`;

describe('the courses API: reading', () => {
  it('asks for a page of courses with the query it is given', async () => {
    const send = answering(200, { items: [COURSE], nextCursor: null });
    const result = await fetchCourses('search=price&limit=24', session(send));
    expect(request(send)).toEqual(['GET', 'http://api.test/courses?search=price&limit=24']);
    expect(result).toEqual({ ok: true, data: { items: [COURSE], nextCursor: null } });
  });

  it('reads a course with no content, as one from before courses had content', async () => {
    const legacy = aCourse({ content: null, published: false });
    const send = answering(200, legacy);
    expect(await fetchCourse(COURSE_ID, session(send))).toEqual({ ok: true, data: legacy });
  });

  it('keeps an id from reaching into another path', async () => {
    const send = answering(404, { error: { code: 'not_found', message: 'x', requestId: 'r' } });
    const result = await fetchCourse('../me', session(send));
    expect(sent(send)[0]).toBe('http://api.test/courses/..%2Fme');
    expect(result).toMatchObject({ ok: false, kind: 'not_found' });
  });

  it('reads a course of a type this build does not know, and the rest of its page', async () => {
    const odd = { ...COURSE, content: { kind: 'podcast', feed: 'https://x.example.org' } };
    const other = { kind: 'other' };
    expect(await fetchCourse(COURSE_ID, session(answering(200, odd)))).toMatchObject({
      ok: true,
      data: { title: COURSE.title, content: other },
    });
    const page = answering(200, { items: [odd, COURSE], nextCursor: null });
    expect(await fetchCourses('limit=24', session(page))).toMatchObject({
      ok: true,
      data: { items: [{ content: other }, { content: COURSE.content }] },
    });
  });

  it('does not take a known type with details missing for a new one', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = { ...COURSE, content: { kind: 'link' } };
    const answer = await fetchCourse(COURSE_ID, session(answering(200, broken)));
    expect(answer).toMatchObject({ kind: 'unreadable' });
  });

  it('asks the progress routes for the courses to report on and their learners', async () => {
    const page = {
      items: [{ id: COURSE_ID, title: 'A', published: true, learners: 3, completed: 1 }],
      nextCursor: null,
    };
    const list = answering(200, page);
    const listed = await fetchReportCourses('limit=24', session(list));
    expect(listed).toEqual({ ok: true, data: page });
    expect(request(list)).toEqual(['GET', 'http://api.test/progress/courses?limit=24']);
    const learners = answering(200, { items: [aLearner()], nextCursor: 'n' });
    const result = await fetchCourseLearners(COURSE_ID, 'limit=50', session(learners));
    expect(request(learners)).toEqual([
      'GET',
      `http://api.test/progress/courses/${COURSE_ID}/learners?limit=50`,
    ]);
    expect(result).toEqual({ ok: true, data: { items: [aLearner()], nextCursor: 'n' } });
  });
});

describe('the courses API: changes', () => {
  it('creates a course with its content', async () => {
    const send = answering(201, COURSE);
    const body = {
      title: 'Handling price objections',
      content: {
        kind: 'link' as const,
        url: 'https://learn.example.org/price',
        completionRule: 'on_confirm' as const,
      },
    };
    await createCourse(body, session(send));
    expect(request(send)).toEqual(['POST', 'http://api.test/courses']);
    expect(sent(send)[1].body).toBe(JSON.stringify(body));
  });

  it('changes only what it is given', async () => {
    const send = answering(200, COURSE);
    await updateCourse(COURSE_ID, { title: 'New title' }, session(send));
    expect(request(send)).toEqual(['PATCH', ONE]);
    expect(sent(send)[1].body).toBe('{"title":"New title"}');
  });

  it('publishes and unpublishes', async () => {
    const on = answering(200, COURSE);
    await setCoursePublished(COURSE_ID, true, session(on));
    expect(request(on)).toEqual(['POST', `${ONE}/publish`]);
    const off = answering(200, aCourse({ published: false }));
    await setCoursePublished(COURSE_ID, false, session(off));
    expect(request(off)).toEqual(['POST', `${ONE}/unpublish`]);
  });

  it('says a refused publish is a conflict', async () => {
    const send = answering(409, { error: { code: 'conflict', message: 'x', requestId: 'r' } });
    expect(await setCoursePublished(COURSE_ID, true, session(send))).toMatchObject({
      ok: false,
      kind: 'conflict',
    });
  });

  it('enrols and removes one person', async () => {
    const put = answering(200, anEnrolment());
    await enrolPerson(COURSE_ID, LEARNER_ID, session(put));
    expect(request(put)).toEqual(['PUT', `${ONE}/enrolments/${LEARNER_ID}`]);
    const del = answering(200, anEnrolment({ removedAt: '2026-11-04T00:00:00.000Z' }));
    await removeEnrolment(COURSE_ID, LEARNER_ID, session(del));
    expect(request(del)).toEqual(['DELETE', `${ONE}/enrolments/${LEARNER_ID}`]);
  });
});
