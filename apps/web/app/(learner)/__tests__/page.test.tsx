import { cleanup, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { learningSummary, myCourse } from '../../../test/learning';
import { signedInAs } from '../../../test/me';
import { resetRequest } from '../../../test/next-headers';
import { navigation, resetNavigation } from '../../../test/next-navigation';
import { renderInTheme } from '../../../test/render';
import { readAiCoach } from '../../_api/ai-coach';
import type { ApiFailure } from '../../_api/call';
import { listMyConnections } from '../../_api/connections';
import { listMyCourses, readMyCourse, readMyProfile, readMySummary } from '../../_api/learning';
import { loadMe } from '../../_api/me';
import { readMcpConnection } from '../../_api/mcp-connection';
import AnalyticsPage from '../analytics/page';
import CoachPage from '../coach/page';
import CoursePage, { generateMetadata } from '../courses/[courseId]/(course)/page';
import CoursesPage from '../courses/(list)/page';
import LearnerLayout from '../layout';
import HomePage from '../(home)/page';
import PlayPage from '../play/page';
import SettingsPage from '../settings/page';
import UpskillPage, { generateMetadata as upskillTitle } from '../skills/[skillId]/page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../test/next-headers')).headersMock);
vi.mock('../../_api/ai-coach', async (load) => ({
  ...(await load<object>()),
  readAiCoach: vi.fn(),
}));
vi.mock('../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../_api/connections', () => ({ listMyConnections: vi.fn() }));
vi.mock('../../_api/mcp-connection', () => ({ readMcpConnection: vi.fn() }));
vi.mock('../../_api/learning', () => ({
  listMyCourses: vi.fn(),
  readMyCourse: vi.fn(),
  readMyProfile: vi.fn(),
  readMySummary: vi.fn(),
}));

const SKILL_ID = 'bab10bea-b66e-40d9-aa78-16a46718e1ff';
const PROFILE = {
  userId: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
  teams: [],
  skills: [{ skillId: SKILL_ID, name: 'Negotiation', level: 2, target: 4, gap: 2 }],
  weaknesses: [SKILL_ID],
  updatedAt: '2026-12-21T16:48:31.392Z',
};
const DOWN: ApiFailure = { code: 'unreachable', status: 0, requestId: null };

/** The page inside the frame, as a person sees it. */
const open = async (path: string, page: ReactNode) => {
  navigation.pathname = path;
  return renderInTheme(await LearnerLayout({ children: page }));
};
const NO_QUERY = Promise.resolve({});
const analytics = (skill?: string) => AnalyticsPage({ searchParams: Promise.resolve({ skill }) });
const course = (courseId: string) =>
  CoursePage({ params: Promise.resolve({ courseId }), searchParams: NO_QUERY });
const upskill = (skillId: string) => UpskillPage({ params: Promise.resolve({ skillId }) });
const title = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  resetNavigation('/');
  resetRequest();
  vi.mocked(readMcpConnection)
    .mockReset()
    .mockResolvedValue({
      ok: true,
      data: { enabled: false, url: null, providers: [] },
    });
  vi.mocked(loadMe).mockReset().mockResolvedValue(signedInAs());
  // On, with nothing set: the coach of the install.
  vi.mocked(readAiCoach)
    .mockReset()
    .mockResolvedValue({ ok: true, data: { isOn: true, name: null, url: null, picture: null } });
  vi.mocked(readMySummary).mockReset().mockResolvedValue({ ok: true, data: learningSummary() });
  vi.mocked(readMyProfile).mockReset().mockResolvedValue({ ok: true, data: PROFILE });
  vi.mocked(listMyCourses)
    .mockReset()
    .mockResolvedValue({ ok: true, data: { items: [], nextCursor: null } });
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('with sample data', () => {
  beforeEach(() => {
    vi.stubEnv('LMS_SAMPLE_LEARNER', 'true');
    vi.stubEnv('NODE_ENV', 'development');
  });

  it('needs no API', async () => {
    await open('/settings', await SettingsPage({ searchParams: NO_QUERY }));
    expect(readMcpConnection).not.toHaveBeenCalled();
    cleanup();
    await open('/', await HomePage({}));
    await open('/courses', await CoursesPage({}));
    await open('/courses/sales-onboarding', await course('sales-onboarding'));
    expect(loadMe).not.toHaveBeenCalled();
    expect(listMyCourses).not.toHaveBeenCalled();
    await open('/settings', await SettingsPage({ searchParams: NO_QUERY }));
    expect(listMyConnections).not.toHaveBeenCalled();
    await open('/analytics', await analytics());
    await open('/skills/closing-deals', await upskill('closing-deals'));
    expect(readMyCourse).not.toHaveBeenCalled();
    expect(readMySummary).not.toHaveBeenCalled();
    expect(readMyProfile).not.toHaveBeenCalled();
  });

  it('shows the coach and every skill with its score', async () => {
    await open('/', await HomePage({}));
    const coach = screen.getByRole('region', { name: 'Your coach' });
    expect(within(coach).getByRole('link', { name: 'Talk to your coach' })).toBeTruthy();
    const cards = within(screen.getByRole('list', { name: 'Your skills' })).getAllByRole(
      'listitem',
    );
    expect(cards.map((card) => card.textContent)).toEqual([
      'Lead generation20%Upskill',
      'Discovery calls0%Upskill',
      'Closing dealsUpskill',
      'Sales operations50%Upskill',
    ]);
    expect(screen.getByRole('img', { name: 'No score yet' })).toBeTruthy();
  });

  it('opens a skill from every Upskill button, with Home still marked', async () => {
    await open('/', await HomePage({}));
    const links = screen.getAllByRole('link', { name: /^Upskill in/ });
    const paths = links.map((link) => link.getAttribute('href') ?? '');
    expect(paths).toHaveLength(4);
    for (const path of paths) {
      cleanup();
      await open(path, await upskill(path.replace('/skills/', '')));
      expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('true');
    }
  });

  it('opens the asked course and the asked skill', async () => {
    await open('/courses/sales-onboarding', await course('sales-onboarding'));
    expect(title()).toBe('Sales onboarding');
    cleanup();
    await open('/analytics', await analytics('closing-deals'));
    expect(screen.getByRole('button', { name: 'Closing deals', pressed: true })).toBeTruthy();
    const params = Promise.resolve({ courseId: 'sales-onboarding' });
    expect(await generateMetadata({ params, searchParams: NO_QUERY })).toEqual({
      title: 'Sales onboarding · Open LMS',
    });
  });

  it('gives each item of a course an address of its own', async () => {
    await open('/courses/sales-onboarding', await course('sales-onboarding'));
    const item = screen.getByRole('link', { name: 'Open Ask the sales coach' });
    expect(item.getAttribute('href')).toBe('/play?item=ask-the-sales-coach');
  });

  it('says so for a course or a skill that is not there', async () => {
    await open('/courses/nope', await course('nope'));
    expect(title()).toBe('This course does not exist');
    cleanup();
    await open('/skills/nope', await upskill('nope'));
    expect(title()).toBe('This page does not exist');
  });
});

describe('in production, even with the sample setting on', () => {
  beforeEach(() => {
    vi.stubEnv('LMS_SAMPLE_LEARNER', 'true');
    vi.stubEnv('NODE_ENV', 'production');
    vi.mocked(listMyConnections).mockResolvedValue({ ok: true, data: { items: [] } });
  });

  it.each([
    ['/', () => HomePage({}), 'Home', /^No courses yet/],
    [
      '/settings',
      () => SettingsPage({ searchParams: NO_QUERY }),
      'Settings',
      'Your admin has not turned on any connectors yet.',
    ],
    ['/coach', () => CoachPage({}), 'Your coach', /not connected yet/],
    ['/play', () => PlayPage({}), 'Your course', /not connected yet/],
  ])('says what is missing on %s, with the real person', async (path, page, heading, text) => {
    vi.mocked(readMyProfile).mockResolvedValue({ ok: true, data: { ...PROFILE, skills: [] } });
    await open(path, await page());
    expect(title()).toBe(heading);
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByText('Someone Example, open menu')).toBeTruthy();
    expect(screen.queryByText(/Your logo|Your company/)).toBeNull();
  });

  it('shows only the allowed connection, without sample connectors', async () => {
    const url = 'https://learn.example.org/mcp';
    vi.mocked(readMcpConnection).mockResolvedValue({
      ok: true,
      data: { enabled: true, url, providers: ['claude'] },
    });
    await open('/settings', await SettingsPage({ searchParams: NO_QUERY }));
    expect(screen.getByText(url)).toBeTruthy();
    expect(screen.queryByText(/ChatGPT|Connect your work|not turned on any/)).toBeNull();
  });

  it('shows the courses as cards beside the coach from the settings', async () => {
    vi.mocked(readMyProfile).mockResolvedValue({ ok: true, data: { ...PROFILE, skills: [] } });
    vi.stubEnv('LMS_COACH_URL', 'https://coach.example.org/i/1');
    vi.stubEnv('LMS_COACH_NAME', 'Ada');
    vi.mocked(listMyCourses).mockResolvedValue({
      ok: true,
      data: { items: [myCourse()], nextCursor: null },
    });
    await open('/', await HomePage({}));
    const coach = within(screen.getByRole('region', { name: 'Your coach' }));
    const talk = coach.getByRole('button', { name: 'Talk to your coach' });
    expect(talk).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask your coach' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Upskill in Fire safety at work' })).toBeTruthy();
  });

  it('says every course is finished only when the server holds no more', async () => {
    vi.mocked(readMyProfile).mockResolvedValue({ ok: true, data: { ...PROFILE, skills: [] } });
    const offline = { ...myCourse(), state: 'completed' as const, available: false };
    vi.mocked(listMyCourses).mockResolvedValueOnce({
      ok: true,
      data: { items: [offline], nextCursor: null },
    });
    await open('/', await HomePage({}));
    expect(screen.getByText('You have finished all your courses.')).toBeTruthy();
    cleanup();
    vi.mocked(listMyCourses)
      .mockResolvedValueOnce({ ok: true, data: { items: [offline], nextCursor: 'next' } })
      .mockResolvedValueOnce({ ok: true, data: { items: [myCourse()], nextCursor: null } });
    await open('/', await HomePage({}));
    expect(screen.queryByText(/finished all/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Upskill in Fire safety at work' })).toBeTruthy();
  });

  it('stops at a list that never ends, and says that the courses could not load', async () => {
    vi.mocked(readMyProfile).mockResolvedValue({ ok: true, data: { ...PROFILE, skills: [] } });
    const items = [{ ...myCourse(), available: false }];
    vi.mocked(listMyCourses).mockResolvedValue({ ok: true, data: { items, nextCursor: 'more' } });
    await open('/', await HomePage({}));
    expect(screen.getByText('Your courses could not load.')).toBeTruthy();
    expect(listMyCourses).toHaveBeenCalledTimes(50);
  });

  it('shows the coach on Home before it is connected, and offers nothing that would not open', async () => {
    await open('/', await HomePage({}));
    const coach = within(screen.getByRole('region', { name: 'Your coach' }));
    expect(coach.getByText('Not connected yet')).toBeTruthy();
    expect(coach.queryByRole('link')).toBeNull();
    expect(coach.queryByRole('button')).toBeNull();
    cleanup();
    await open('/settings', await SettingsPage({ searchParams: NO_QUERY }));
    expect(screen.queryByText('Ask your coach')).toBeNull();
  });

  it('leads from the address of the coach to Home, where the coach is', async () => {
    vi.stubEnv('LMS_COACH_URL', 'https://coach.example.org/i/1');
    await expect(CoachPage({})).rejects.toThrow('NEXT_REDIRECT /');
    expect(navigation.redirect).toHaveBeenCalledWith('/');
  });

  it('still shows the coach when the courses could not load', async () => {
    vi.mocked(readMyProfile).mockResolvedValue({ ok: true, data: { ...PROFILE, skills: [] } });
    vi.stubEnv('LMS_COACH_URL', 'https://coach.example.org/i/1');
    vi.mocked(listMyCourses).mockResolvedValue({ ok: false, reason: 'unavailable' } as never);
    await open('/', await HomePage({}));
    expect(screen.getByRole('region', { name: 'Your coach' })).toBeTruthy();
    expect(screen.getByText('Your courses could not load.')).toBeTruthy();
  });
});

describe("the person's own skills and progress", () => {
  it('shows each skill on Home with its level, and a dot only when a target says how it is going', async () => {
    const skills = [
      ...PROFILE.skills,
      { skillId: crypto.randomUUID(), name: 'Discovery', level: 4, target: 3 },
      { skillId: crypto.randomUUID(), name: 'Forecasting', level: 3 },
      { skillId: crypto.randomUUID(), name: 'Objections', target: 3 },
    ];
    vi.mocked(readMyProfile).mockResolvedValue({ ok: true, data: { ...PROFILE, skills } });
    await open('/', await HomePage({}));
    const cards = within(screen.getByRole('list', { name: 'Your skills' })).getAllByRole(
      'listitem',
    );
    const pictures = (card: HTMLElement) =>
      within(card)
        .queryAllByRole('img')
        .map((image) => image.getAttribute('aria-label'));
    expect(cards.map((card) => [card.textContent, pictures(card)])).toEqual([
      ['NegotiationLevel 2/5Upskill', ['Needs work']],
      ['DiscoveryLevel 4/5Upskill', ['On track']],
      ['ForecastingLevel 3/5Upskill', []],
      ['ObjectionsUpskill', ['Not started', 'No score yet']],
    ]);
    const link = screen.getByRole('link', { name: 'Upskill in Negotiation' });
    expect(link.getAttribute('href')).toBe(`/skills/${SKILL_ID}`);
    expect(listMyCourses).not.toHaveBeenCalled();
  });

  it('says so on Home when the profile cannot be read, never that there are no skills', async () => {
    vi.mocked(readMyProfile).mockResolvedValue({ ok: false, failure: DOWN });
    await open('/', await HomePage({}));
    expect(screen.getByText('We could not reach the server')).toBeTruthy();
    expect(screen.queryByText(/^No courses yet/)).toBeNull();
  });

  it('opens a skill of the profile, by name and level, with nothing invented under it', async () => {
    await open(`/skills/${SKILL_ID}`, await upskill(SKILL_ID));
    expect(title()).toBe('Negotiation');
    expect(screen.getByText('Level 2 of 5 · Target 4')).toBeTruthy();
    expect(screen.getByText('No courses here yet.')).toBeTruthy();
    const params = Promise.resolve({ skillId: SKILL_ID });
    expect(await upskillTitle({ params })).toEqual({ title: 'Negotiation · Open LMS' });
  });

  it('says so for a skill that is not in the profile', async () => {
    await open('/skills/closing-deals', await upskill('closing-deals'));
    expect(title()).toBe('This page does not exist');
  });

  it('opens analytics on all courses, or on the asked skill', async () => {
    await open('/analytics', await analytics());
    expect(screen.getByText('Not started').nextElementSibling?.textContent).toBe('1');
    cleanup();
    await open('/analytics', await analytics(SKILL_ID));
    expect(screen.getByRole('button', { name: 'Negotiation', pressed: true })).toBeTruthy();
  });

  it('shows no figures at all when either half of analytics cannot be read', async () => {
    for (const call of [readMySummary, readMyProfile]) {
      vi.mocked(call).mockResolvedValueOnce({ ok: false, failure: DOWN });
      await open('/analytics', await analytics());
      expect(screen.getByText('We could not reach the server')).toBeTruthy();
      expect(screen.queryByText('Finished')).toBeNull();
      cleanup();
    }
  });

  it('says so, and names no skill, when the profile cannot be read', async () => {
    vi.mocked(readMyProfile).mockResolvedValue({ ok: false, failure: DOWN });
    await open(`/skills/${SKILL_ID}`, await upskill(SKILL_ID));
    expect(screen.getByText('We could not reach the server')).toBeTruthy();
    const params = Promise.resolve({ skillId: SKILL_ID });
    expect(await upskillTitle({ params })).toEqual({ title: 'Skill · Open LMS' });
  });
});

it('shows the name of the install, in the page and in the browser tab', async () => {
  vi.stubEnv('LMS_NAME', 'Example Academy');
  await open('/', await HomePage({}));
  expect(screen.getByRole('link', { name: 'Example Academy' })).toBeTruthy();
  expect(screen.getByRole('contentinfo').textContent).toContain('Example Academy');
  const home = await import('../(home)/page');
  expect(await home.generateMetadata({})).toEqual({ title: 'Home · Example Academy' });
});

it.each(['https://cdn.example.org/logo.svg', '/logo.svg'])(
  'shows the logo at %s in place of the name, which a screen reader still hears',
  async (address) => {
    vi.stubEnv('LMS_NAME', 'Example Academy');
    vi.stubEnv('LMS_LOGO', address);
    await open('/', await HomePage({}));
    const logo = within(screen.getByRole('link', { name: 'Example Academy' })).getByRole('img');
    expect(logo.getAttribute('src')).toBe(address);
  },
);

it.each(['javascript:alert(1)', '//elsewhere.example/logo.svg', 'http://example.org/logo.svg'])(
  'keeps the name when the logo address is %s',
  async (address) => {
    vi.stubEnv('LMS_NAME', 'Example Academy');
    vi.stubEnv('LMS_LOGO', address);
    await open('/', await HomePage({}));
    const link = screen.getByRole('link', { name: 'Example Academy' });
    expect(within(link).queryByRole('img')).toBeNull();
  },
);
