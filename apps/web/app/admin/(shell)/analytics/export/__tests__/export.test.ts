// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../../../test/me';
import { aReportCourse, aSummary, aTeam, TEAM_ID } from '../../../../../../test/progress';
import { fetchReportCourses } from '../../../../../_api/courses';
import { loadMe, type MeResult } from '../../../../../_api/me';
import { fetchLearningSummary, fetchUnitProgress } from '../../../../../_api/progress';
import { GET } from '../route';

vi.mock('../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../_api/courses', () => ({ fetchReportCourses: vi.fn() }));
vi.mock('../../../../../_api/progress', () => ({
  fetchLearningSummary: vi.fn(),
  fetchUnitProgress: vi.fn(),
}));

const get = (query = '') => GET(new Request(`http://web.test/admin/analytics/export${query}`));
const linesOf = async (response: Response) => (await response.text()).trimEnd().split('\r\n');
const FORBIDDEN = { ok: false, kind: 'forbidden' } as const;

/** Someone who manages one team and nothing across the organisation. */
function teamManager(): MeResult {
  const admin = signedInAs('admin');
  if (admin.kind !== 'ok') {
    throw new Error('not signed in');
  }
  const held = { orgUnitId: TEAM_ID, role: 'manager', permissions: ['progress.read'] } as const;
  const me = { ...admin.me, roles: [], permissions: [], unitRoles: [held] };
  return { kind: 'ok', me } as unknown as MeResult;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadMe).mockResolvedValue(signedInAs('admin'));
  vi.mocked(fetchLearningSummary).mockResolvedValue({ ok: true, data: aSummary() });
  vi.mocked(fetchUnitProgress).mockResolvedValue({
    ok: true,
    data: { items: [aTeam({ name: '=HYPERLINK("x")' })], nextCursor: null },
  });
  vi.mocked(fetchReportCourses).mockResolvedValue({
    ok: true,
    data: { items: [aReportCourse()], nextCursor: null },
  });
});

describe('the exported file', () => {
  it('holds the page: the period, the one before, teams, courses and days', async () => {
    const response = await get();
    expect(response.headers.get('Content-Type')).toBe('text/csv; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Content-Disposition')).toBe(
      'attachment; filename="learning-30-days-2026-12-22.csv"',
    );
    expect(await linesOf(response)).toEqual([
      '"Counted","Name","Enrolled","Completed","Completion rate (%)"',
      '"Last 30 days","All teams",3912,97,',
      '"The 30 days before","All teams",3000,100,',
      '"Now","All teams",122,60,49',
      `"Now, by team at the top","'=HYPERLINK(""x"")",40,30,75`,
      '"Now, by course","Handling price objections",50,42,84',
      '"By day","24 hours to 2026-12-21 10:00 UTC",3900,90,',
      '"By day","24 hours to 2026-12-22 10:00 UTC",12,7,',
    ]);
  });

  it('holds every team, not only the first page', async () => {
    const page = (name: string, nextCursor: string | null) => ({
      ok: true as const,
      data: { items: [aTeam({ name })], nextCursor },
    });
    vi.mocked(fetchUnitProgress)
      .mockResolvedValueOnce(page('One', 'next'))
      .mockResolvedValueOnce(page('Two', null));
    const data = aSummary({ unit: { id: TEAM_ID, name: 'Sales' } });
    vi.mocked(fetchLearningSummary).mockResolvedValue({ ok: true, data });
    const text = await (await get(`?days=7&team=${TEAM_ID}`)).text();
    expect(text).toContain('"One"');
    expect(text).toContain('"Two"');
    expect(text).toContain('"Now, by team right under it"');
    expect(fetchUnitProgress).toHaveBeenLastCalledWith(`parentId=${TEAM_ID}&cursor=next&limit=100`);
    expect(fetchLearningSummary).toHaveBeenCalledWith(`days=7&unit=${TEAM_ID}`);
  });

  it('asks for no courses for a manager of some teams, and says whose numbers they are', async () => {
    vi.mocked(loadMe).mockResolvedValue(teamManager());
    const data = aSummary({ covers: { units: [TEAM_ID] } });
    vi.mocked(fetchLearningSummary).mockResolvedValue({ ok: true, data });
    const text = await (await get()).text();
    expect(text).toContain('"Your teams"');
    expect(text).not.toContain('All teams');
    expect(fetchReportCourses).not.toHaveBeenCalled();
  });
});

describe('an export that cannot be made', () => {
  it.each([fetchLearningSummary, fetchUnitProgress, fetchReportCourses])(
    'goes back to the same page and says so, never a file with a part missing',
    async (read) => {
      vi.mocked(read).mockResolvedValue(FORBIDDEN);
      const response = await get(`?team=${TEAM_ID}`);
      expect(response.status).toBe(303);
      expect(response.headers.get('Location')).toBe(
        `/admin/analytics?days=30&team=${TEAM_ID}&export=failed`,
      );
    },
  );

  it('reads nothing for someone who may not open the page', async () => {
    vi.mocked(loadMe).mockResolvedValue(signedInAs('author'));
    const response = await get();
    expect(response.headers.get('Location')).toBe('/admin/analytics');
    expect(fetchLearningSummary).not.toHaveBeenCalled();
  });
});
