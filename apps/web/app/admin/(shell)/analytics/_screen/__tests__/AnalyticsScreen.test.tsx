import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aReportCourse, aSummary, aTeam, TEAM_ID } from '../../../../../../test/progress';
import { renderInTheme } from '../../../../../../test/render';
import { AnalyticsScreen } from '../AnalyticsScreen';
import type { AnalyticsView, CoursesView } from '../load';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/admin/analytics',
}));

const STATE = { days: '30', team: null, q: null, after: null } as const;
const DOWN = { kind: 'problem', problem: { kind: 'unavailable', reason: 'network' } } as const;
const rows = (changes: Partial<Extract<CoursesView, { kind: 'rows' }>> = {}): CoursesView => ({
  kind: 'rows',
  state: STATE,
  rows: [aReportCourse()],
  next: null,
  recovered: false,
  ...changes,
});
const view = (changes: Partial<AnalyticsView> = {}): AnalyticsView => ({
  state: STATE,
  figures: { kind: 'figures', summary: aSummary() },
  teams: { kind: 'rows', rows: [aTeam()], more: false },
  courses: rows(),
  teamGone: false,
  ...changes,
});
const show = (changes: Partial<AnalyticsView> = {}) =>
  renderInTheme(<AnalyticsScreen view={view(changes)} />);
const bars = () => within(screen.getByRole('list', { name: 'Courses' }));

beforeEach(() => {
  Object.values(router).forEach((mock) => mock.mockReset());
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe('the analytics page', () => {
  it('shows the figures, and each course with the way to its learners', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Analytics');
    expect(screen.getByText('3,912')).toBeTruthy();
    const row = bars().getByRole('listitem');
    expect(row.textContent).toContain('42 of 50 finished');
    expect(row.textContent).toContain('84%');
    expect(bars().getByRole('link').getAttribute('href')).toBe(
      `/admin/analytics/${aReportCourse().id}?course=Handling+price+objections`,
    );
  });

  it('leads to the learning paths, for a manager of some teams too', () => {
    show({ courses: null });
    const tabs = within(screen.getByRole('tablist', { name: 'Analytics sections' }));
    expect(tabs.getByRole('tab', { selected: true }).textContent).toBe('Overview');
    expect(tabs.getByRole('tab', { name: 'Learning paths' }).getAttribute('href')).toBe(
      '/admin/analytics/paths',
    );
  });

  it('asks for another period, and keeps the search', async () => {
    const state = { ...STATE, q: 'price' };
    show({ state, courses: rows({ state }) });
    await userEvent.click(screen.getByRole('tab', { name: '7 days' }));
    expect(router.push).toHaveBeenCalledWith('/admin/analytics?days=7&q=price', { scroll: false });
  });

  it('offers a search and pages only when there is more than one page', async () => {
    show();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    cleanup();
    show({ courses: rows({ next: 'more' }) });
    expect(screen.getByRole('searchbox')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(router.push).toHaveBeenCalledWith('/admin/analytics?after=more', { scroll: false });
  });

  it('shows a manager of some teams their figures and no courses', () => {
    const summary = aSummary({ covers: { units: [TEAM_ID] } });
    show({ figures: { kind: 'figures', summary }, courses: null });
    expect(screen.getByText(/in the teams you manage/)).toBeTruthy();
    expect(screen.queryByText('Completion by course')).toBeNull();
  });
});

describe('the teams on the analytics page', () => {
  it('shows each day as a table too, for someone who cannot see the chart', () => {
    show();
    const table = within(screen.getByRole('table', { name: 'Learning activity' }));
    expect(table.getByRole('row', { name: 'Dec 21 90 3,900' })).toBeTruthy();
    expect(screen.getByText('Days end at 10:00 UTC')).toBeTruthy();
  });

  it('opens a team with its own numbers, and keeps the period', () => {
    show({ state: { ...STATE, days: '7' } });
    const teams = within(screen.getByRole('list', { name: 'Teams' }));
    expect(teams.getByRole('link', { name: 'Sales' }).getAttribute('href')).toBe(
      `/admin/analytics?days=7&team=${TEAM_ID}`,
    );
  });

  it('names the team chosen, and exports that team', () => {
    const summary = aSummary({ unit: { id: TEAM_ID, name: 'Sales' } });
    const state = { ...STATE, team: TEAM_ID };
    show({ state, figures: { kind: 'figures', summary }, courses: rows({ state }) });
    expect(screen.getByText('How learning is going in Sales.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Team/ }).textContent).toContain('Sales');
    const form = screen.getByRole('button', { name: 'Export' }).closest('form');
    expect(form?.getAttribute('action')).toBe('/admin/analytics/export');
    expect(Object.fromEntries(new FormData(form ?? undefined))).toEqual({
      days: '30',
      team: TEAM_ID,
    });
  });

  it('offers no filter where there are no teams', () => {
    show({ teams: { kind: 'rows', rows: [], more: false } });
    expect(screen.queryByRole('button', { name: /^Team/ })).toBeNull();
    expect(screen.queryByText('Completion by team')).toBeNull();
  });

  it('says that the team in the address is gone, or that the file could not be made', () => {
    show({ teamGone: true });
    expect(screen.getByText(/That team is gone/)).toBeTruthy();
    cleanup();
    renderInTheme(<AnalyticsScreen view={view()} exportFailed />);
    expect(screen.getByText(/The file could not be made/)).toBeTruthy();
  });
});

describe('the analytics page with something missing', () => {
  it('draws no bar for a course no one is enrolled in, and names gold only when it is there', () => {
    show({ courses: rows({ rows: [aReportCourse({ learners: 0, completed: 0 })] }) });
    expect(bars().getByRole('listitem').textContent).toBe(
      'Handling price objectionsNo one enrolled',
    );
    expect(screen.queryByText('Gold is under 60%')).toBeNull();
    cleanup();
    show({ courses: rows({ rows: [aReportCourse({ completed: 10 })] }) });
    expect(screen.getByText('Gold is under 60%')).toBeTruthy();
  });

  it('says there are no courses yet', () => {
    show({ courses: rows({ rows: [] }) });
    expect(screen.getByText('No courses yet')).toBeTruthy();
  });

  it('says a search found nothing, and clears only the search', () => {
    const state = { ...STATE, days: '90', q: 'zzz' } as const;
    show({ state, courses: rows({ state, rows: [] }) });
    expect(screen.getByText('No courses match')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Clear search' }).getAttribute('href')).toBe(
      '/admin/analytics?days=90',
    );
  });

  it('keeps one part when the other could not be read', () => {
    show({ figures: DOWN });
    expect(screen.getByRole('alert').textContent).toContain('We could not reach the server');
    expect(bars().getByRole('link')).toBeTruthy();
    cleanup();
    show({ courses: { ...DOWN, state: STATE } });
    expect(screen.getByText('3,912')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('still says a team is chosen when its figures could not be read', () => {
    show({ state: { ...STATE, team: TEAM_ID }, figures: DOWN });
    expect(screen.getByRole('button', { name: /^Team/ }).textContent).toContain('Chosen team');
  });

  it('says it once when neither could be read', () => {
    show({ figures: DOWN, teams: DOWN, courses: { ...DOWN, state: STATE } });
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByRole('tablist', { name: 'Period' })).toBeNull();
    expect(screen.getByRole('tablist', { name: 'Analytics sections' })).toBeTruthy();
  });
});
