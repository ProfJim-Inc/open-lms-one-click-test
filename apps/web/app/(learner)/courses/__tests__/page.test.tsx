import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { myCourse } from '../../../../test/learning';
import { signedInAs } from '../../../../test/me';
import { resetRequest } from '../../../../test/next-headers';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import type { ApiFailure } from '../../../_api/call';
import { listMyCourses } from '../../../_api/learning';
import { loadMe } from '../../../_api/me';
import { listMyPaths } from '../../../_api/my-paths';
import CoursesPage, { generateMetadata } from '../(list)/page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../test/next-headers')).headersMock);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../_api/learning', () => ({ listMyCourses: vi.fn() }));
vi.mock('../../../_api/my-paths', () => ({ listMyPaths: vi.fn(), readMyPath: vi.fn() }));

const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const fail = (failure: Partial<ApiFailure>) =>
  vi.mocked(listMyCourses).mockResolvedValue({
    ok: false,
    failure: { code: 'internal', status: 500, requestId: null, ...failure },
  });
const open = async () => renderInTheme(await CoursesPage({}));

beforeEach(() => {
  resetNavigation('/courses');
  resetRequest();
  vi.mocked(loadMe).mockReset().mockResolvedValue(signedInAs());
  vi.mocked(listMyCourses)
    .mockReset()
    .mockResolvedValue({ ok: true, data: { items: [myCourse()], nextCursor: 'more' } });
  vi.mocked(listMyPaths).mockResolvedValue({ ok: true, data: { items: [], nextCursor: null } });
});
afterEach(cleanup);

describe('the My courses page', () => {
  it('lists the first page of the person’s courses', async () => {
    await open();
    expect(heading()).toBe('My courses');
    expect(screen.getByText('Fire safety at work')).toBeTruthy();
  });

  it('reads one page, never the whole list', async () => {
    await open();
    expect(listMyCourses).toHaveBeenCalledTimes(1);
    expect(listMyCourses).toHaveBeenCalledWith(undefined);
  });

  it('shows the courses when the learning paths cannot be read', async () => {
    vi.mocked(listMyPaths).mockResolvedValue({
      ok: false,
      failure: { code: 'internal', status: 500, requestId: null },
    });
    await open();
    expect(screen.getByText('Fire safety at work')).toBeTruthy();
    expect(screen.getByText(/Your learning paths could not load/)).toBeTruthy();
  });

  it('asks for no courses before it knows who is signed in', async () => {
    vi.mocked(loadMe).mockResolvedValue({ kind: 'signed_out' });
    await open();
    expect(heading()).toBe('You are signed out');
    expect(listMyCourses).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<ApiFailure>, string]>([
    [
      'the sign-in ended in between',
      { code: 'unauthenticated', status: 401 },
      'You are signed out',
    ],
    [
      'the account was turned off',
      { code: 'deactivated', status: 403 },
      'Your account is turned off',
    ],
    [
      'the sign-in server is down',
      { code: 'auth_unavailable', status: 503 },
      'The sign-in server is not answering',
    ],
    [
      'the API cannot be reached',
      { code: 'unreachable', status: 0 },
      'We could not reach the server',
    ],
    ['the API fails', { code: 'internal', status: 500 }, 'Something went wrong'],
    ['the answer makes no sense', { code: 'unexpected', status: 200 }, 'Something went wrong'],
  ])('says why when %s', async (_name, failure, title) => {
    fail(failure);
    await open();
    expect(heading()).toBe(title);
    expect(screen.queryByText('Fire safety at work')).toBeNull();
  });

  it('shows the reference of a failure so support can find it', async () => {
    fail({ requestId: 'req-42' });
    await open();
    expect(screen.getByText('req-42')).toBeTruthy();
  });

  it('is named in the browser tab', async () => {
    expect(await generateMetadata({})).toEqual({ title: 'My courses · Open LMS' });
  });
});
