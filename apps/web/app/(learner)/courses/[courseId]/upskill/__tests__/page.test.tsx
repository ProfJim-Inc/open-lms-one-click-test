import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { COURSE_ID, launchedCourse, myCourse } from '../../../../../../test/learning';
import { signedInAs } from '../../../../../../test/me';
import { resetRequest } from '../../../../../../test/next-headers';
import { resetNavigation } from '../../../../../../test/next-navigation';
import { outline } from '../../../../../../test/outline';
import { renderInTheme } from '../../../../../../test/render';
import { readMyCourse, readMyOutline } from '../../../../../_api/learning';
import { loadMe } from '../../../../../_api/me';
import UpskillPage from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../test/next-navigation')).navigationMock,
);
vi.mock(
  'next/headers',
  async () => (await import('../../../../../../test/next-headers')).headersMock,
);
vi.mock('../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../_api/learning', () => ({
  readMyCourse: vi.fn(),
  readMyOutline: vi.fn(),
  launchCourse: vi.fn(),
}));

const failed = {
  ok: false as const,
  failure: { code: 'internal' as const, status: 500, requestId: null },
};
const open = async () =>
  renderInTheme(await UpskillPage({ params: Promise.resolve({ courseId: COURSE_ID }) }));
const pressed = () => screen.getByRole('button', { pressed: true }).textContent;

beforeEach(() => {
  resetNavigation(`/courses/${COURSE_ID}/upskill`);
  resetRequest();
  vi.mocked(loadMe).mockReset().mockResolvedValue(signedInAs());
  vi.mocked(readMyOutline).mockReset().mockResolvedValue({ ok: true, data: outline() });
  vi.mocked(readMyCourse)
    .mockReset()
    .mockResolvedValue({
      ok: true,
      data: myCourse({ itemCounts: { total: 4, completed: 1 } }),
    });
});
afterEach(cleanup);

it('lists what is in the course, and says so where a type has nothing', async () => {
  await open();
  expect(pressed()).toBe('Courses');
  expect(screen.getAllByRole('listitem')).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Roleplay' }));
  expect(screen.getByText('No roleplays here yet.')).toBeTruthy();
});

it('opens on the type a course of one coach has', async () => {
  vi.mocked(readMyCourse).mockResolvedValue({ ok: true, data: launchedCourse('coach') });
  await open();
  expect(pressed()).toBe('Coaches');
  expect(screen.getByRole('link', { name: 'Start Giving feedback' })).toBeTruthy();
  expect(readMyOutline).not.toHaveBeenCalled();
});

it('says why when the course or its items could not be read', async () => {
  vi.mocked(readMyOutline).mockResolvedValue(failed);
  await open();
  expect(screen.queryByRole('list')).toBeNull();
  cleanup();
  vi.mocked(readMyCourse).mockResolvedValue(failed);
  await open();
  expect(screen.queryByRole('list')).toBeNull();
});
