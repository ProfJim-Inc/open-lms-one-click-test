import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { COURSE_ID } from '../../../../../../test/courses';
import { personWith } from '../../../../../../test/me';
import { renderInTheme } from '../../../../../../test/render';
import { fetchCourseLearners } from '../../../../../_api/courses';
import { loadMe } from '../../../../../_api/me';
import page from '../page';

vi.mock('../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../_api/courses', () => ({
  fetchCourseLearners: vi.fn(),
  fetchReportCourses: vi.fn(),
}));

afterEach(cleanup);

it("refuses a manager of some teams, who may not read a course's learners", async () => {
  const held = {
    orgUnitId: 'aaaaaaaa-0000-4000-8000-000000000005',
    role: 'manager' as const,
    permissions: ['people.read' as const, 'progress.read' as const],
  };
  vi.mocked(loadMe).mockResolvedValue({
    kind: 'ok',
    me: { ...personWith(), unitRoles: [held] },
  });
  renderInTheme(await page({ params: Promise.resolve({ id: COURSE_ID }) }));
  expect(screen.getByText('This report is not part of your account')).toBeTruthy();
  expect(fetchCourseLearners).not.toHaveBeenCalled();
});
