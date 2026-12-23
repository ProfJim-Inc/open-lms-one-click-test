import type { Role } from '@open-lms/contracts';
import { act, cleanup, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../test/me';
import { resetRequest } from '../../../../test/next-headers';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { loadMe, type MeResult } from '../../../_api/me';
import * as analytics from '../analytics/page';
import * as brand from '../brand/page';
import * as courses from '../courses/page';
import AdminShellLayout from '../layout';
import OrganisationLayout from '../organisation/layout';
import * as organisation from '../organisation/page';
import * as overview from '../page';
import * as people from '../people/page';
import * as roles from '../roles/page';
import * as ai from '../settings/ai/page';
import * as aiCoach from '../settings/ai-coach/page';
import * as audit from '../settings/audit-log/page';
import * as connectors from '../settings/connectors/page';
import * as signIn from '../settings/sign-in/page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../test/next-headers')).headersMock);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));

const REFUSED = 'You do not have access to this page';
const NO_ACCESS = 'You do not have admin access';
interface PageModule {
  default: () => Promise<ReactNode>;
  generateMetadata: () => Promise<{ title: string }>;
}
interface PageUnderTest {
  module: PageModule;
  title: string;
  /** A section that keeps its heading in a layout of its own. */
  layout?: (props: { children: ReactNode }) => Promise<ReactNode>;
}
const PAGES: Record<string, PageUnderTest> = {
  overview: { module: overview, title: 'Home' },
  people: { module: people, title: 'People' },
  organisation: { module: organisation, title: 'Teams', layout: OrganisationLayout },
  courses: { module: courses, title: 'Courses' },
  analytics: { module: analytics, title: 'Analytics' },
  roles: { module: roles, title: 'Roles' },
  brand: { module: brand, title: 'Brand' },
  connectors: { module: connectors, title: 'Connectors' },
  'sign-in': { module: signIn, title: 'Sign-in' },
  ai: { module: ai, title: 'AI provider' },
  'ai-coach': { module: aiCoach, title: 'AI coach' },
  audit: { module: audit, title: 'Audit log' },
};
const KEYS = Object.keys(PAGES);
const FULL_RAIL = ['Home', 'People', 'Teams', 'Courses', 'Analytics', 'Roles', 'Brand', 'Settings'];
// These pages have a heading of their own; every other page is headed by its title.
const HEADINGS: Record<string, string | RegExp> = {
  brand: 'Your logo, your colors',
  overview: /^Good (morning|afternoon|evening), Someone$/,
  people: 'Your people',
  roles: 'Who can do what',
  audit: 'Every change, newest first',
  courses: 'Your courses',
};
const headingOf = (key: string): string | RegExp | undefined => HEADINGS[key] ?? PAGES[key]?.title;

const answer = (result: MeResult) => vi.mocked(loadMe).mockResolvedValue(result);
const headings = () => screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent);

async function titleOfPage(key: string): Promise<string | null> {
  const { module, layout } = PAGES[key] as PageUnderTest;
  const page = await module.default();
  const { unmount } = await act(async () =>
    renderInTheme(layout ? await layout({ children: page }) : page),
  );
  const [title = null] = headings();
  unmount();
  return title;
}

async function openedBy(...roles: Role[]): Promise<string[]> {
  answer(signedInAs(...roles));
  const opened: string[] = [];
  for (const key of KEYS) {
    const heading = headingOf(key);
    const title = (await titleOfPage(key)) ?? '';
    if (heading instanceof RegExp ? heading.test(title) : heading === title) {
      opened.push(key);
    }
  }
  return opened;
}

async function renderLayout() {
  return renderInTheme(await AdminShellLayout({ children: <h1 data-testid="page">The page</h1> }));
}
const menuLinks = () =>
  within(screen.getByRole('navigation', { name: 'Admin' }))
    .getAllByRole('link')
    .map((link) => link.textContent);

beforeEach(() => {
  resetNavigation();
  resetRequest();
  vi.mocked(loadMe).mockReset();
});
afterEach(cleanup);

describe('which pages each role can open by typing the address', () => {
  it.each<[string, Role[], string[]]>([
    ['an IT admin', ['it_admin'], KEYS],
    ['an admin', ['admin'], KEYS.filter((key) => key !== 'ai')],
    ['an author', ['author'], ['overview', 'courses']],
    ['a manager', ['manager'], ['overview', 'people', 'organisation', 'analytics']],
    ['a person with no role', [], []],
  ])('%s', async (_name, roles, expected) => {
    expect(await openedBy(...roles)).toEqual(expected);
  });

  it('shows a refused page as "no access", under its one heading', async () => {
    answer(signedInAs('manager'));
    renderInTheme(await roles.default());
    expect(headings()).toEqual([REFUSED]);
  });

  it.each(KEYS)('draws nothing of %s for a signed-out person', async (key) => {
    answer({ kind: 'signed_out' });
    expect(await titleOfPage(key)).toBe('You are signed out');
  });

  it.each(KEYS)('names %s in the browser tab only for a person who may open it', async (key) => {
    answer(signedInAs('it_admin'));
    expect((await PAGES[key]?.module.generateMetadata())?.title).toBe(
      `${PAGES[key]?.title} · Open LMS admin`,
    );
    answer({ kind: 'signed_out' });
    expect((await PAGES[key]?.module.generateMetadata())?.title).toBe(
      'You are signed out · Open LMS admin',
    );
  });
});

describe('the shell around the pages', () => {
  it('is drawn, with the page inside, for a person with admin access', async () => {
    answer(signedInAs('manager'));
    await renderLayout();
    expect(within(screen.getByRole('main')).getByTestId('page')).toBeTruthy();
  });

  it.each<[string, Role[], string[]]>([
    ['an IT admin', ['it_admin'], FULL_RAIL],
    ['an admin', ['admin'], FULL_RAIL],
    ['an author', ['author'], ['Home', 'Courses']],
    ['a manager', ['manager'], ['Home', 'People', 'Teams', 'Analytics']],
  ])('lists only what %s can open', async (_name, roles, expected) => {
    answer(signedInAs(...roles));
    await renderLayout();
    expect(menuLinks()).toEqual(expected);
  });

  it.each<[string, MeResult, string]>([
    ['a signed-out person', { kind: 'signed_out' }, 'Run interactive learning that sticks'],
    ['a person with no admin permission', signedInAs(), NO_ACCESS],
    ['a person the API refuses', { kind: 'forbidden' }, NO_ACCESS],
    ['a person whose account is turned off', { kind: 'deactivated' }, 'Your account is turned off'],
    [
      'anyone while the sign-in server is down',
      { kind: 'unavailable', reason: 'auth' },
      'The sign-in server is not answering',
    ],
  ])(
    'is replaced by a plain page for %s, and the page is not drawn',
    async (_name, result, title) => {
      answer(result);
      await renderLayout();
      expect(headings()).toEqual([expect.stringContaining(title)]);
      expect(screen.queryByTestId('page')).toBeNull();
      expect(screen.queryByRole('navigation')).toBeNull();
    },
  );
});
