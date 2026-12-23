import { cleanup, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import { readBrandToEdit } from '../../../../../_api/brand';
import Page from '../../page';
import { COPY } from '../copy';

vi.mock('../../../../../_api/brand', async (original) => ({
  ...(await original<object>()),
  readBrandToEdit: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../actions', () => ({ changeLookAction: vi.fn(), changePictureAction: vi.fn() }));
vi.mock('../../../../_guard/admin-page', () => ({
  adminTitle: vi.fn(),
  adminPage: (_key: string, render: (given: object) => ReactNode) => () =>
    render({ entry: { path: '/admin/brand' } }),
}));

const open = async () => renderInTheme(await (Page as unknown as () => Promise<ReactNode>)());
const color = () => screen.queryByRole('button', { name: new RegExp(`^${COPY.mainColor}`) });

afterEach(cleanup);

it('starts from the saved colors', async () => {
  const look = { mainColor: '#7A1F2B', accentColor: '#C2410C' };
  vi.mocked(readBrandToEdit).mockResolvedValue({
    ok: true,
    data: { look, logo: null, background: null },
  } as Awaited<ReturnType<typeof readBrandToEdit>>);
  await open();
  expect(color()?.textContent).toBe('#7A1F2B');
});

it('offers nothing to change when the saved brand could not be read', async () => {
  vi.mocked(readBrandToEdit).mockResolvedValue({
    ok: false,
    kind: 'unavailable',
    reason: 'network',
  } as Awaited<ReturnType<typeof readBrandToEdit>>);
  await open();
  expect(color()).toBeNull();
  expect(screen.queryByRole('button', { name: COPY.publish })).toBeNull();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(COPY.title);
});
