import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COURSE_ID } from '../../../../../../../test/learning';
import { signedInAs } from '../../../../../../../test/me';
import { resetRequest } from '../../../../../../../test/next-headers';
import { resetNavigation } from '../../../../../../../test/next-navigation';
import { ITEMS, outline } from '../../../../../../../test/outline';
import { renderInTheme } from '../../../../../../../test/render';
import type { FailureCode } from '../../../../../../_api/call';
import { launchItem, readMyOutline } from '../../../../../../_api/learning';
import { loadMe } from '../../../../../../_api/me';
import ItemPage, { generateMetadata } from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../../test/next-navigation')).navigationMock,
);
vi.mock(
  'next/headers',
  async () => (await import('../../../../../../../test/next-headers')).headersMock,
);
vi.mock('../../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../../_api/learning', () => ({
  readMyCourse: vi.fn(),
  readMyOutline: vi.fn(),
  launchItem: vi.fn(),
}));

const props = (itemId: string = ITEMS.pricing, query: Record<string, string> = {}) => ({
  params: Promise.resolve({ courseId: COURSE_ID, itemId }),
  searchParams: Promise.resolve(query),
});
const open = async (...args: Parameters<typeof props>) =>
  renderInTheme(await ItemPage(props(...args)));
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  resetNavigation(`/courses/${COURSE_ID}/items/${ITEMS.pricing}`);
  resetRequest();
  vi.mocked(loadMe).mockReset().mockResolvedValue(signedInAs());
  vi.mocked(launchItem).mockReset();
  vi.mocked(readMyOutline).mockReset().mockResolvedValue({ ok: true, data: outline() });
});
afterEach(cleanup);

describe('the page of one item', () => {
  it('is headed by the item, and launches nothing while it is drawn', async () => {
    await open();
    expect(heading()).toBe('Our pricing page');
    expect(launchItem).not.toHaveBeenCalled();
  });

  it('says so for an item that is not in the course', async () => {
    await open('4d5e6f7a-0000-4000-8000-000000000099');
    expect(heading()).toBe('This item is not in the course');
  });

  it.each<[FailureCode, number, string]>([
    ['not_found', 404, 'This course does not exist'],
    ['not_enrolled', 403, 'You are not enrolled in this course'],
    ['course_not_published', 409, 'This course is not available right now'],
    ['unreachable', 0, 'We could not reach the server'],
    ['internal', 500, 'Something went wrong'],
  ])('says why when the course answers %s', async (code, status, title) => {
    vi.mocked(readMyOutline).mockResolvedValue({
      ok: false,
      failure: { code, status, requestId: null },
    });
    await open();
    expect(heading()).toBe(title);
  });

  it('says the page did not open when the new tab was sent back here', async () => {
    await open(ITEMS.pricing, { open: 'failed' });
    expect(screen.getByText(/The page could not be opened/)).toBeTruthy();
  });

  it('names the browser tab after the item', async () => {
    expect(await generateMetadata(props())).toEqual({ title: 'Our pricing page · Open LMS' });
  });
});
