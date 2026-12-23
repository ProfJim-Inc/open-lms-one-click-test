import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ATTEMPT_ID,
  LAUNCH_ID,
  attemptProgress,
  COURSE_ID,
  launchAnswer,
  myCourse,
} from '../../../../test/learning';
import {
  confirmFinished,
  disconnect,
  fetchCourses,
  launch,
  OFFLINE,
  readCourse,
  saveMyName,
  sendProgress,
  startSignIn,
} from '../learner-api';

type Init = RequestInit & { headers?: Record<string, string> };
const json = (status: number, body: unknown) => Response.json(body, { status });
function answerWith(response: Response | Error) {
  const fetcher = vi.fn<(url: string, init: Init) => Promise<Response>>(async () => {
    if (response instanceof Error) {
      throw response;
    }
    return response;
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
const sent = (fetcher: ReturnType<typeof answerWith>) => fetcher.mock.calls[0] ?? ['', {}];
const page = { items: [myCourse()], nextCursor: null };

afterEach(() => vi.unstubAllGlobals());

describe('what the browser sends to its own web server', () => {
  it('asks for the next page of courses by its cursor', async () => {
    const fetcher = answerWith(json(200, page));
    await fetchCourses('next page+1');
    const [url, init] = sent(fetcher);
    expect(url).toBe('/learner-api/me/courses?cursor=next%20page%2B1');
    expect(init.method).toBe('GET');
  });

  it('reads one course with a GET', async () => {
    const fetcher = answerWith(json(200, myCourse()));
    expect(await readCourse(COURSE_ID)).toEqual({ ok: true, data: myCourse() });
    expect(sent(fetcher)[0]).toBe(`/learner-api/me/courses/${COURSE_ID}`);
    expect(sent(fetcher)[1].method).toBe('GET');
  });

  it('launches a course with a post that carries no body', async () => {
    const fetcher = answerWith(json(200, launchAnswer()));
    await launch(COURSE_ID);
    const [url, init] = sent(fetcher);
    expect(url).toBe(`/learner-api/me/courses/${COURSE_ID}/launch`);
    expect(init).toMatchObject({ method: 'POST', body: undefined });
  });

  it('reports progress as JSON', async () => {
    const fetcher = answerWith(json(200, attemptProgress()));
    await sendProgress(ATTEMPT_ID, {
      launchId: LAUNCH_ID,
      positionSeconds: 12,
      watchedSeconds: 10,
    });
    const [url, init] = sent(fetcher);
    expect(url).toBe(`/learner-api/me/attempts/${ATTEMPT_ID}/progress`);
    expect(init.body).toBe(`{"launchId":"${LAUNCH_ID}","positionSeconds":12,"watchedSeconds":10}`);
    expect(init.headers?.['content-type']).toBe('application/json');
  });

  it('lets every progress report outlive the page', async () => {
    const fetcher = answerWith(json(200, attemptProgress()));
    await sendProgress(ATTEMPT_ID, {
      launchId: LAUNCH_ID,
      positionSeconds: 12,
      watchedSeconds: 10,
    });
    expect(sent(fetcher)[1].keepalive).toBe(true);
  });

  it('confirms a course is finished', async () => {
    const fetcher = answerWith(json(200, attemptProgress()));
    await confirmFinished(ATTEMPT_ID);
    expect(sent(fetcher)[0]).toBe(`/learner-api/me/attempts/${ATTEMPT_ID}/complete`);
  });

  it("changes the person's own name, naming nobody", async () => {
    const answer = { displayName: 'Li Wei', canChange: true };
    const fetcher = answerWith(json(200, answer));
    expect(await saveMyName('Li Wei')).toEqual({ ok: true, data: answer });
    const [url, init] = sent(fetcher);
    expect([url, init.method, init.body]).toEqual([
      '/learner-api/me/name',
      'POST',
      '{"displayName":"Li Wei"}',
    ]);
  });

  it('never names another site and sends no sign-in of its own', async () => {
    const fetcher = answerWith(json(200, page));
    await fetchCourses('c');
    const [url, init] = sent(fetcher);
    expect(url.startsWith('/learner-api/')).toBe(true);
    expect(init.credentials).toBe('same-origin');
    expect(Object.keys(init.headers ?? {})).toEqual(['accept']);
  });
});

describe('what the browser makes of the answer', () => {
  it('hands back the data in the shared shape', async () => {
    answerWith(json(200, page));
    expect(await fetchCourses('c')).toEqual({ ok: true, data: page });
  });

  it('treats an answer in the wrong shape as a server fault', async () => {
    answerWith(json(200, { items: 'nope' }));
    expect(await fetchCourses('c')).toEqual({
      ok: false,
      failure: { code: 'unexpected', status: 502, requestId: null },
    });
  });

  it('passes on the code and the reference of a refusal', async () => {
    answerWith(json(403, { error: { code: 'not_enrolled', requestId: 'req-7' } }));
    expect(await launch(COURSE_ID)).toEqual({
      ok: false,
      failure: { code: 'not_enrolled', status: 403, requestId: 'req-7' },
    });
  });

  it('keeps the status of a failure it cannot read, such as a page from a proxy', async () => {
    answerWith(new Response('<html>Bad gateway</html>', { status: 502 }));
    expect(await launch(COURSE_ID)).toEqual({
      ok: false,
      failure: { code: 'unexpected', status: 502, requestId: null },
    });
  });

  it('says it is offline when the request never gets an answer', async () => {
    answerWith(new TypeError('Failed to fetch'));
    expect(await launch(COURSE_ID)).toEqual({
      ok: false,
      failure: { code: OFFLINE, status: 0, requestId: null },
    });
  });
});

describe('connecting an account', () => {
  it('only ever hands back a web address to go to', async () => {
    const url = 'https://accounts.example.test/sign-in';
    answerWith(json(200, { url }));
    expect(await startSignIn('google_drive')).toEqual({ ok: true, data: { url } });
    answerWith(json(200, { url: 'javascript:alert(1)' }));
    expect(await startSignIn('google_drive')).toMatchObject({ ok: false });
  });

  it('disconnects with a DELETE', async () => {
    const fetcher = answerWith(json(200, null));
    expect(await disconnect('google_drive')).toEqual({ ok: true, data: null });
    expect(sent(fetcher)[0]).toBe('/learner-api/me/connectors/google_drive');
    expect(sent(fetcher)[1].method).toBe('DELETE');
  });
});
