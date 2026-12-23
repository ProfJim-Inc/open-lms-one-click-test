import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { learningSummary } from '../../../../../test/learning';
import { renderInTheme } from '../../../../../test/render';
import type { MyLearningSummary, MyRecentCourse } from '@open-lms/contracts';
import type { SkillProgress } from '../../../_learning/model';
import { totalsOf } from '../../../_learning/totals';
import { Analytics } from '../Analytics';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../test/next-navigation')).navigationMock,
);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const AT = '2026-12-10T09:00:00.000Z';
const NOW = new Date('2026-12-22T10:00:00.000Z');
beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }));
/** The day as this machine's time zone has it, the way the page writes it. */
const dayOf = (iso: string, year?: 'numeric') =>
  new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year }).format(new Date(iso));
const skill = (over: Partial<SkillProgress>): SkillProgress => ({
  id: 'negotiation',
  title: 'Negotiation',
  level: null,
  target: null,
  practice: null,
  ...over,
});
const recently = (courseId: string, over: Partial<MyRecentCourse> = {}): MyRecentCourse => ({
  courseId,
  title: 'Fire safety at work',
  state: 'completed',
  progress: 1,
  lastActivityAt: AT,
  ...over,
});
const NONE = { total: 0, notStarted: 0, inProgress: 0, completed: 0 };
const show = (over: Partial<MyLearningSummary>, skills: SkillProgress[] = [], open?: string) =>
  renderInTheme(
    <Analytics learning={{ courses: totalsOf(learningSummary(over)), skills }} skill={open} />,
  );
const showNoCourses = (skills: SkillProgress[] = [], open?: string) =>
  show({ courses: NONE }, skills, open);
const figure = (label: string) => screen.getByText(label).nextElementSibling!;

describe('all courses', () => {
  it('shows the totals, the months and the recent courses', () => {
    const months = learningSummary().months.with(-1, { month: '2026-12', completed: 3 });
    show({
      courses: { total: 5, notStarted: 1, inProgress: 1, completed: 3 },
      timeSpentSeconds: 7300,
      months,
      recent: [
        recently('a'),
        recently('b'),
        recently('c'),
        recently('d', { state: 'in_progress', progress: 0.4 }),
      ],
    });
    expect(figure('Finished').textContent).toBe('3');
    expect(figure('In progress').textContent).toBe('1');
    expect(figure('Not started').textContent).toBe('1');
    expect(figure('Time spent').textContent).toBe('2h 1min');
    const chart = within(screen.getByText('Courses finished each month').parentElement!);
    const points = chart.getAllByRole('listitem').map((point) => point.textContent);
    expect(points).toEqual(['0Jul', '0Aug', '0Sep', '0Oct', '0Nov', '3Dec']);
    // Three finished: the scale goes to four, so its middle is a whole course.
    expect(chart.getAllByText(/^[024]$/, { selector: 'span' })).toHaveLength(3);
    const recent = within(screen.getByText('Recent courses').parentElement!);
    expect(recent.getAllByText('Done')).toHaveLength(3);
    expect(recent.getByText('40%')).toBeTruthy();
    expect(recent.getAllByText(dayOf(AT))).toHaveLength(4);
  });

  it('names the year of a course that was not this year', () => {
    show({ recent: [recently('a', { lastActivityAt: '2025-03-14T09:00:00.000Z' })] });
    expect(screen.getByText(dayOf('2025-03-14T09:00:00.000Z', 'numeric'))).toBeTruthy();
    expect(screen.getByText(/2025$/)).toBeTruthy();
  });

  it.each([
    [0, 'No time recorded yet'],
    [59, '<1min'],
    [60, '1min'],
    [3600, '1h 0min'],
  ])('writes %i seconds as %s', (seconds, text) => {
    show({ timeSpentSeconds: seconds });
    const time = figure('Time spent');
    const said = time.querySelector('[role="img"]')?.getAttribute('aria-label');
    expect(said ?? time.textContent).toBe(text);
  });

  it('draws no chart and no list before anything was opened', () => {
    show({});
    expect(screen.getByText('Finish a course to see it here.')).toBeTruthy();
    expect(screen.getByText('Courses you open show here.')).toBeTruthy();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });
});

describe('one skill of the profile', () => {
  it.each([
    [{ level: 2, target: 4 }, ['2/5', '4/5', '2']],
    [{ level: 4, target: 3 }, ['4/5', '3/5', '0']],
    [{ level: 3 }, ['3/5', 'No target set', 'Needs a level and a target']],
    [{ target: 3 }, ['Not measured yet', '3/5', 'Needs a level and a target']],
  ])('shows %o as it is, and no score', (standing, expected) => {
    showNoCourses([skill(standing)], 'negotiation');
    const shown = ['Your level', 'Target for your role', 'Levels to go'].map((label) => {
      const said = figure(label).querySelector('[role="img"]')?.getAttribute('aria-label');
      return said ?? figure(label).textContent;
    });
    expect(shown).toEqual(expected);
    expect(screen.getByText('No scores yet')).toBeTruthy();
  });

  it('opens on all courses for a skill that is not in the profile, and changes by a press', () => {
    showNoCourses([skill({ level: 2 })], 'gone');
    expect(screen.getByRole('button', { name: 'All courses', pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Negotiation' }));
    expect(screen.getByText('Your level')).toBeTruthy();
  });

  it('offers no choice when the profile has no skills', () => {
    showNoCourses();
    expect(screen.queryByRole('group', { name: 'Show' })).toBeNull();
    expect(screen.getByText('No courses yet')).toBeTruthy();
  });
});
