import { cleanup, screen as page } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connection } from '../../../test/connections';
import { myCourse } from '../../../test/learning';
import { signedInAs } from '../../../test/me';
import { renderInTheme } from '../../../test/render';
import { listMyConnections } from '../../_api/connections';
import { listMyCourses, readMyCourse, readMyProfile } from '../../_api/learning';
import { readMcpConnection, type EnabledConnection } from '../../_api/mcp-connection';
import { loadMe } from '../../_api/me';
import { listMyPaths, readMyPath } from '../../_api/my-paths';
import HomePage from '../(home)/page';
import { currentTheme } from '../_themes';
import type { LoadingScreen } from '../_themes/types';
import CoursesPage from '../courses/(list)/page';
import SettingsPage from '../settings/page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../test/next-headers')).headersMock);
vi.mock('../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../_api/connections', () => ({ listMyConnections: vi.fn() }));
vi.mock('../../_api/mcp-connection', () => ({ readMcpConnection: vi.fn() }));
vi.mock('../../_api/learning', () => ({
  listMyCourses: vi.fn(),
  readMyCourse: vi.fn(),
  readMyProfile: vi.fn(),
}));
vi.mock('../../_api/my-paths', () => ({ listMyPaths: vi.fn(), readMyPath: vi.fn() }));

const NO_SKILLS = {
  userId: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
  teams: [],
  skills: [],
  weaknesses: [],
  updatedAt: '2026-12-21T16:48:31.392Z',
};
const DOWN = { ok: false, failure: { code: 'unreachable', status: 0, requestId: null } } as const;
type McpConnection = EnabledConnection | { enabled: false; url: null; providers: [] };
const OFF: McpConnection = { enabled: false, url: null, providers: [] };
const ON: McpConnection = {
  enabled: true,
  url: 'https://learn.example.org/mcp',
  providers: ['chatgpt'],
};

const hasCourses = (...items: ReturnType<typeof myCourse>[]) =>
  vi.mocked(listMyCourses).mockResolvedValue({ ok: true, data: { items, nextCursor: null } });
const hasMcp = (data: McpConnection) =>
  vi.mocked(readMcpConnection).mockResolvedValue({ ok: true, data });
const hasConnectors = (...items: ReturnType<typeof connection>[]) =>
  vi.mocked(listMyConnections).mockResolvedValue({ ok: true, data: { items } });

const PAGES = { home: HomePage, courses: CoursesPage, settings: SettingsPage };
type Page = keyof typeof PAGES;

/** Opens the page and leaves it; true when it was no more than the "No courses yet" card. */
async function visit(name: Page): Promise<boolean> {
  renderInTheme((await PAGES[name]({ searchParams: Promise.resolve({}) })) as ReactNode);
  const isCard = page.queryByRole('heading', { name: 'No courses yet' }) !== null;
  cleanup();
  return isCard;
}

/** A learning path with one course to do, which the list of courses does not hold. */
function hasPath(): void {
  const { course } = myCourse();
  const path = { id: 'path', title: 'Onboarding', description: null, dueAt: null, overdue: false };
  const facts = { assignedAt: '2026-11-16T09:00:00.000Z', completedAt: null };
  const progress = { completedCourses: 0, totalCourses: 1 };
  const next = { id: course.id, title: course.title };
  vi.mocked(listMyPaths).mockResolvedValue({
    ok: true,
    data: { items: [{ ...path, ...facts, ...progress, nextCourse: next }], nextCursor: null },
  });
  vi.mocked(readMyPath).mockResolvedValue(DOWN);
  vi.mocked(readMyCourse).mockResolvedValue(DOWN);
}

/** How the page looks while it loads: as the small card, or in its full shape. */
function shapeOf(screen: LoadingScreen, hasCoach = false): 'card' | 'full' {
  const { Loading } = currentTheme();
  const drawn = (each: LoadingScreen) => {
    const { container } = renderInTheme(<Loading screen={each} hasCoach={hasCoach} />);
    const shapes = container.querySelectorAll('[data-maker-skeleton]').length;
    cleanup();
    return shapes;
  };
  return drawn(screen) === drawn('notice') ? 'card' : 'full';
}

beforeEach(async () => {
  vi.mocked(loadMe).mockResolvedValue(signedInAs());
  // With no skills, Home shows the courses.
  vi.mocked(readMyProfile).mockResolvedValue({ ok: true, data: NO_SKILLS });
  hasCourses(myCourse());
  hasMcp(ON);
  hasConnectors();
  vi.mocked(listMyPaths).mockResolvedValue({ ok: true, data: { items: [], nextCursor: null } });
  await visit('home');
  await visit('courses');
  await visit('settings');
});
afterEach(cleanup);

describe('what a page looks like while it loads', () => {
  it.each([
    ['no courses', []],
    ['one course', [myCourse()]],
    ['only a course taken down', [myCourse({ available: false })]],
  ])('is as small as the page was, and only then: %s, with a learning path', async (_, courses) => {
    hasCourses(...courses);
    hasPath();
    for (const name of ['home', 'courses'] as const) {
      expect([name, (await visit(name)) ? 'card' : 'full']).toEqual([name, shapeOf(name)]);
    }
  });

  it.each(['home', 'courses', 'settings'] as const)('%s is its full shape', (name) => {
    expect(shapeOf(name)).toBe('full');
  });

  it.each([
    ['home', 'courses'],
    ['courses', 'home'],
  ] as const)('after an empty %s, %s is the small card too', async (first, other) => {
    // Only the first has been seen since: content on one page clears what the other said.
    await visit(first);
    hasCourses();
    await visit(first);
    expect([shapeOf(first), shapeOf(other), shapeOf('settings')]).toEqual(['card', 'card', 'full']);
  });

  it('settings with nothing to set is the small card, and says nothing about courses', async () => {
    hasMcp(OFF);
    await visit('settings');
    expect([shapeOf('settings'), shapeOf('courses')]).toEqual(['card', 'full']);
  });

  it('settings with only a connector keeps its shape', async () => {
    hasMcp(OFF);
    await visit('settings');
    hasConnectors(connection());
    await visit('settings');
    expect(shapeOf('settings')).toBe('full');
  });

  it('a home with a coach keeps its shape, for the coach stands beside the card', async () => {
    hasCourses();
    await visit('home');
    expect(shapeOf('home', true)).toBe('full');
  });

  it('a first course brings the full shape back everywhere', async () => {
    hasCourses();
    await visit('home');
    hasCourses(myCourse());
    await visit('courses');
    expect([shapeOf('courses'), shapeOf('home')]).toEqual(['full', 'full']);
  });

  it('a list with only courses taken down keeps its shape, whatever the home says', async () => {
    hasCourses(myCourse({ available: false }));
    await visit('courses');
    await visit('home');
    expect(shapeOf('courses')).toBe('full');
  });

  it('a page that could not load says nothing about what is there', async () => {
    vi.mocked(listMyCourses).mockResolvedValue(DOWN);
    vi.mocked(readMcpConnection).mockResolvedValue(DOWN);
    await visit('home');
    await visit('courses');
    await visit('settings');
    expect([shapeOf('home'), shapeOf('courses'), shapeOf('settings')]).toEqual([
      'full',
      'full',
      'full',
    ]);
  });
});
