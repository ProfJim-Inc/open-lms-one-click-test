import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aReportCourse, aSummary, aTeam, TEAM_ID } from '../../../../../../test/progress';
import { fetchReportCourses } from '../../../../../_api/courses';
import { fetchLearningSummary, fetchUnitProgress } from '../../../../../_api/progress';
import { loadAnalytics } from '../load';

vi.mock('../../../../../_api/courses', () => ({ fetchReportCourses: vi.fn() }));
vi.mock('../../../../../_api/progress', () => ({
  fetchLearningSummary: vi.fn(),
  fetchUnitProgress: vi.fn(),
}));

const STATE = { days: '90', team: null, q: null, after: null } as const;
const courses = { items: [aReportCourse()], nextCursor: null };
const teams = { items: [aTeam()], nextCursor: 'more' };
const FAILED = { ok: false, kind: 'error', requestId: 'r1' } as const;

beforeEach(() => {
  vi.mocked(fetchLearningSummary).mockReset().mockResolvedValue({ ok: true, data: aSummary() });
  vi.mocked(fetchUnitProgress).mockReset().mockResolvedValue({ ok: true, data: teams });
  vi.mocked(fetchReportCourses).mockReset().mockResolvedValue({ ok: true, data: courses });
});

describe('what the analytics page reads', () => {
  it('is the summary of the period, the top teams and one page of courses', async () => {
    const view = await loadAnalytics(STATE, true);
    expect(fetchLearningSummary).toHaveBeenCalledWith('days=90');
    expect(fetchUnitProgress).toHaveBeenCalledWith('limit=8');
    expect(view.figures).toEqual({ kind: 'figures', summary: aSummary() });
    expect(view.teams).toEqual({ kind: 'rows', rows: teams.items, more: true });
    expect(view.courses).toMatchObject({ kind: 'rows', rows: courses.items });
  });

  it('is all of one team when one is chosen', async () => {
    await loadAnalytics({ ...STATE, team: TEAM_ID }, true);
    expect(fetchLearningSummary).toHaveBeenCalledWith(`days=90&unit=${TEAM_ID}`);
    expect(fetchUnitProgress).toHaveBeenCalledWith(`parentId=${TEAM_ID}&limit=8`);
    expect(fetchReportCourses).toHaveBeenCalledWith(`unit=${TEAM_ID}&limit=8`);
  });

  it('is no courses for a manager of some teams', async () => {
    const view = await loadAnalytics(STATE, false);
    expect(view.courses).toBeNull();
    expect(fetchReportCourses).not.toHaveBeenCalled();
  });

  it('is everyone again, and says so, when the team cannot be seen', async () => {
    vi.mocked(fetchLearningSummary).mockResolvedValueOnce({ ok: false, kind: 'not_found' });
    const view = await loadAnalytics({ ...STATE, team: TEAM_ID }, true);
    expect(view).toMatchObject({ teamGone: true, state: { team: null } });
    expect(fetchLearningSummary).toHaveBeenLastCalledWith('days=90');
  });

  it('keeps what could be read when another part fails', async () => {
    vi.mocked(fetchLearningSummary).mockResolvedValueOnce(FAILED);
    const one = await loadAnalytics(STATE, true);
    expect(one.figures).toEqual({ kind: 'problem', problem: { kind: 'error', requestId: 'r1' } });
    expect([one.teams.kind, one.courses?.kind]).toEqual(['rows', 'rows']);

    vi.mocked(fetchUnitProgress).mockResolvedValueOnce(FAILED);
    vi.mocked(fetchReportCourses).mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    const other = await loadAnalytics(STATE, true);
    expect(other.figures.kind).toBe('figures');
    expect([other.teams.kind, other.courses?.kind]).toEqual(['problem', 'problem']);
  });

  it('starts at the first page again when the page link went stale', async () => {
    vi.mocked(fetchReportCourses).mockResolvedValueOnce({
      ok: false,
      kind: 'invalid',
      paths: ['query.cursor'],
    });
    const view = await loadAnalytics({ ...STATE, after: 'old' }, true);
    expect(view.state.after).toBeNull();
    expect(view.courses).toMatchObject({ kind: 'rows', recovered: true });
  });
});
