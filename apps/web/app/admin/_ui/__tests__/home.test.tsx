import { MakerProvider } from '@open-lms/maker-ui';
import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import type { ActivityResult } from '../activity';
import { Home, HomeInShell, type HomeProps } from '../home';
import { dateLine, firstNameOf, greetingAt } from '../home-copy';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);

const TUESDAY_MORNING = new Date(2026, 11, 22, 9, 30);
const EVERYTHING: HomeProps = {
  name: 'Priya Shah',
  coursesPath: '/admin/courses',
  courses: [],
  analyticsPath: '/admin/analytics',
  audit: null,
  now: TUESDAY_MORNING,
};
const open = (props: Partial<HomeProps> = {}) => renderInTheme(<Home {...EVERYTHING} {...props} />);
const region = (name: string) => screen.queryByRole('region', { name });
const newCourse = () => screen.queryByRole('button', { name: 'New course' });

beforeEach(() => resetNavigation());
afterEach(cleanup);

describe('the greeting', () => {
  it('greets the person by first name, under the date', () => {
    open();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Good morning, Priya');
    expect(screen.getByText('Tuesday, 22 December')).toBeTruthy();
  });

  it('greets without a name when only an email is known', () => {
    open({ name: 'first-admin@example.org' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Good morning');
  });

  it.each([
    [0, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [17, 'Good afternoon'],
    [18, 'Good evening'],
    [23, 'Good evening'],
  ])('at %i:00 is "%s"', (hour, expected) => {
    expect(greetingAt(hour)).toBe(expected);
  });

  it('writes the date as weekday, day and month', () => {
    expect(dateLine(new Date(2027, 0, 1))).toBe('Friday, 1 January');
  });

  it.each([
    ['Priya Shah', 'Priya'],
    ['  Priya  Shah ', 'Priya'],
    ['Priya', 'Priya'],
    ['priya.shah@example.org', null],
    ['  ', null],
  ])('calls "%s" %j', (name, expected) => {
    expect(firstNameOf(name)).toBe(expected);
  });

  it('waits for the browser clock instead of guessing one on the server', () => {
    const html = renderToString(
      <MakerProvider>
        <HomeInShell name="Priya Shah" courses={[]} activity={null} />
      </MakerProvider>,
    );
    expect(html).toContain('<h1');
    expect(html).not.toMatch(/Good (morning|afternoon|evening)/);
  });

  it('reads the browser clock once it is there', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 22, 19, 0), toFake: ['Date'] });
    renderInTheme(<HomeInShell name="Priya Shah" courses={[]} activity={null} />);
    vi.useRealTimers();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Good evening, Priya');
  });
});

describe('what Home offers', () => {
  it('is everything, to a person who has courses and analytics', () => {
    open();
    expect([newCourse(), region('Your courses')]).not.toContain(null);
    expect(screen.getByText('Make a course, or see how your people are doing.')).toBeTruthy();
  });

  it('leaves out recent activity for a person who may not read the audit log', () => {
    open();
    expect(region('Recent activity')).toBeNull();
  });

  it('says only what a person without analytics can do', () => {
    open({ analyticsPath: null });
    expect(region('Your courses')).toBeTruthy();
    expect(screen.getByText('Make a course for your people.')).toBeTruthy();
  });

  it('has the results, and no way to start a course, for a person who manages none', () => {
    const course = { id: 'c1', title: 'Price talk', kind: null, state: 'published' } as const;
    const counts = { learners: 412, completed: 264 };
    open({
      coursesPath: null,
      courses: [{ ...course, changed: null, thumbnailUrl: null, counts }],
    });
    expect([newCourse(), region('Your courses')]).toEqual([null, null]);
    expect(screen.getByText('See how your people are doing.')).toBeTruthy();
    const results = within(region('How learning is going') as HTMLElement);
    const link = results.getByRole('link', {
      name: /^Price talk Published 412\slearners • 64%\sdone$/,
    });
    expect(link.getAttribute('href')).toBe('/admin/analytics/c1?course=Price+talk');
    expect(results.getByRole('link', { name: 'See all' }).getAttribute('href')).toBe(
      '/admin/analytics',
    );
  });

  it('says where to look when there are no results, or they could not be read', () => {
    open({ coursesPath: null });
    expect(screen.getByText('Courses show here once someone adds them.')).toBeTruthy();
    cleanup();
    open({ coursesPath: null, courses: null });
    expect(screen.getByText('Open Analytics to try again.')).toBeTruthy();
  });

  it('claims nothing about courses to a person who may not see how they go', () => {
    open({ coursesPath: null, courses: undefined });
    expect(screen.queryAllByRole('region')).toEqual([]);
    expect(screen.queryByText('No courses yet')).toBeNull();
    expect(screen.getByText('See how your people are doing.')).toBeTruthy();
  });

  it('points at the menu for a person with neither', () => {
    open({ coursesPath: null, analyticsPath: null });
    expect(screen.queryAllByRole('region')).toEqual([]);
    expect(screen.getByText('Pick a section from the menu.')).toBeTruthy();
  });
});

describe('until courses have data', () => {
  it('says so, with no made-up figures', () => {
    const { container } = open({ now: null });
    expect(within(region('Your courses') as HTMLElement).getByText('No courses yet')).toBeTruthy();
    expect(container.textContent).not.toMatch(/\d/);
    expect(container.textContent).not.toMatch(/connected|later/);
  });

  it('leads to Courses', async () => {
    open();
    expect(screen.getByRole('link', { name: 'See all' }).getAttribute('href')).toBe(
      '/admin/courses',
    );
    await userEvent.click(newCourse() as HTMLElement);
    expect(navigation.push).toHaveBeenCalledWith('/admin/courses/new');
  });

  it('shows the first courses, each leading to its own page', () => {
    const course = { id: 'c1', title: 'Price talk', kind: 'link', state: 'published' } as const;
    const counts = { learners: 412, completed: 264 };
    open({ courses: [{ ...course, changed: '2 Nov 2026', thumbnailUrl: null, counts }] });
    // Its type and state, as on the Courses page, then how far its people are.
    const link = screen.getByRole('link', {
      name: /^Price talk Web page Published 412\slearners • 64%\sdone$/,
    });
    expect(link.getAttribute('href')).toBe('/admin/courses/c1');
  });

  it('says so when courses could not be read', () => {
    open({ courses: null });
    expect(screen.getByText('Courses could not be shown')).toBeTruthy();
  });
});

describe('recent activity, for a person who may read the audit log', () => {
  const AUDIT_PATH = '/admin/settings/audit-log';
  const ROW = {
    id: 'a',
    at: new Date(TUESDAY_MORNING.getTime() - 12 * 60_000).toISOString(),
    who: 'Asha Rao',
    did: 'gave',
    to: 'Li Wei',
    after: 'the Manager role',
  };
  const openWith = async (result: Promise<ActivityResult>) => {
    await act(async () => {
      open({ audit: { path: AUDIT_PATH, result } });
      await Promise.resolve();
    });
    return within(region('Recent activity') as HTMLElement);
  };

  it('lists each change with its time, and leads to the audit log', async () => {
    const activity = await openWith(Promise.resolve({ kind: 'ok', rows: [ROW] }));
    const item = activity.getByRole('listitem');
    expect(item.textContent).toBe('ARAsha Rao gave Li Wei the Manager role12 min ago');
    expect(activity.getByRole('link', { name: 'Audit log' }).getAttribute('href')).toBe(AUDIT_PATH);
    expect(screen.queryByText('No activity to show yet')).toBeNull();
  });

  it('says so when nothing has changed yet', async () => {
    const activity = await openWith(Promise.resolve({ kind: 'ok', rows: [] }));
    expect(activity.getByText('No changes yet')).toBeTruthy();
  });

  it('says it did not load, and tries again, while the rest of Home stays', async () => {
    const activity = await openWith(Promise.resolve({ kind: 'failed' }));
    expect(activity.getByRole('alert').textContent).toContain('Recent activity did not load');
    await userEvent.click(activity.getByRole('button', { name: 'Try again' }));
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
    expect(region('Your courses')).toBeTruthy();
  });

  it('does not hold Home back while the log is slow', async () => {
    await openWith(new Promise(() => undefined));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Good morning, Priya');
    expect(newCourse()).toBeTruthy();
  });
});
