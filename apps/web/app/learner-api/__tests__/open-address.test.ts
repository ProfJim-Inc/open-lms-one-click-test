import { describe, expect, it, vi } from 'vitest';
import { COURSE_ID, launchAnswer } from '../../../test/learning';
import type { ApiResult } from '../../_api/call';
import { learnerRedirect } from '../learner-route';
import { openAddress } from '../open-address';

const PAGE = `/courses/${COURSE_ID}`;
const LINK = 'https://intranet.example.org/conduct?v=2';
const link = launchAnswer({ content: { kind: 'link', url: LINK, completionRule: 'on_open' } });
const launched = (data = link): ApiResult<typeof link> => ({ ok: true, data });
const refused = (code: 'not_enrolled' | 'internal', status: number): ApiResult<never> => ({
  ok: false,
  failure: { code, status, requestId: null },
});

describe('where "Open the page" sends the new tab', () => {
  it('is the address the launch answered, for a link course', () => {
    expect(openAddress(COURSE_ID, launched())).toBe(LINK);
  });

  it('is the course page, not the file, when the course turned out to be a video', () => {
    expect(openAddress(COURSE_ID, launched(launchAnswer()))).toBe(PAGE);
  });

  it.each([
    ['the learner is not enrolled', refused('not_enrolled', 403)],
    ['the API failed', refused('internal', 500)],
  ])('is the course page, saying it did not open, when %s', (_name, result) => {
    expect(openAddress(COURSE_ID, result)).toBe(`${PAGE}?open=failed`);
  });

  it('is the page of the item, when one item of a course was opened', () => {
    const item = `${PAGE}/items/${COURSE_ID}`;
    expect(openAddress(COURSE_ID, launched(), COURSE_ID)).toBe(LINK);
    expect(openAddress(COURSE_ID, launched(launchAnswer()), COURSE_ID)).toBe(item);
    expect(openAddress(COURSE_ID, refused('internal', 500), COURSE_ID)).toBe(`${item}?open=failed`);
  });

  it('is My courses for an id that is not one', () => {
    expect(openAddress(COURSE_ID, refused('internal', 500), '../x')).toBe('/courses');
    expect(openAddress('../x', refused('internal', 500))).toBe('/courses');
  });
});

describe('a learner route that answers with a new address', () => {
  const form = (headers: Record<string, string>) =>
    new Request('https://lms.example.org/learner-api/me/courses/x/open', {
      method: 'POST',
      headers: { host: 'lms.example.org', ...headers },
    });
  const params = { params: Promise.resolve({ courseId: COURSE_ID }) };
  const SAME = { 'sec-fetch-site': 'same-origin' };

  it('sends the tab on with a 303, so the next request is a plain GET', async () => {
    const response = await learnerRedirect(async () => LINK)(form(SAME), params);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(LINK);
  });

  it('tells the other site nothing about where the tab came from, and is never stored', async () => {
    const response = await learnerRedirect(async () => LINK)(form(SAME), params);
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('hands the address parts to the call', async () => {
    const decide = vi.fn(async () => LINK);
    await learnerRedirect(decide)(form(SAME), params);
    expect(decide).toHaveBeenCalledWith({ courseId: COURSE_ID });
  });

  it('refuses a form posted from another site without launching anything', async () => {
    const decide = vi.fn(async () => LINK);
    const response = await learnerRedirect(decide)(
      form({ 'sec-fetch-site': 'cross-site' }),
      params,
    );
    expect(response.status).toBe(403);
    expect(decide).not.toHaveBeenCalled();
  });

  it('goes to My courses when the call throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = await learnerRedirect(async () => {
      throw new Error('boom');
    })(form(SAME), params);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/courses');
  });
});
