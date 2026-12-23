// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COURSE_ID } from '../../../../../../test/courses';
import { aRule, RULE_ID, UNIT_ID } from '../../../../../../test/enrolment-rules';
import { aGroup, GROUP_ID } from '../../../../../../test/groups';
import { aUnit } from '../../../../../../test/org-units';
import { createRule, deleteRule, dryRunRule } from '../../../../../_api/enrolment-rules';
import { fetchGroups } from '../../../../../_api/groups';
import { fetchUnits } from '../../../../../_api/org-units';
import { assignCourse, countAssignment, findAudiences, unassignCourse } from '../assign';

vi.mock('../../../../../_api/enrolment-rules', () => ({
  createRule: vi.fn(),
  deleteRule: vi.fn(),
  dryRunRule: vi.fn(),
}));
vi.mock('../../../../../_api/groups', () => ({ fetchGroups: vi.fn() }));
vi.mock('../../../../../_api/org-units', () => ({ fetchUnits: vi.fn() }));
vi.mock('../../../../../_api/people', () => ({ fetchPeople: vi.fn() }));

const TARGET = { kind: 'group', groupId: GROUP_ID } as const;
const found = <T>(items: T[], nextCursor: string | null = null) =>
  ({ ok: true, data: { items, nextCursor } }) as const;
const TOP = { groups: { after: null }, units: { after: null } };

beforeEach(() => vi.clearAllMocks());

describe('finding a group or team', () => {
  it('searches both at once, and says where each goes on', async () => {
    const north = aUnit({ id: UNIT_ID, name: 'East', path: [{ id: UNIT_ID, name: 'Sales' }] });
    vi.mocked(fetchGroups).mockResolvedValue(found([aGroup()], 'more'));
    vi.mocked(fetchUnits).mockResolvedValue(found([north]));
    expect(await findAudiences('e', TOP)).toMatchObject({
      kind: 'found',
      groups: {
        items: [{ kind: 'group', id: GROUP_ID, name: 'Field sales', memberCount: 2 }],
        next: 'more',
      },
      units: {
        items: [{ kind: 'unit', id: UNIT_ID, name: 'East', unitKind: 'division', path: 'Sales' }],
        next: null,
      },
    });
    expect(fetchGroups).toHaveBeenCalledWith('q=e&limit=20');
    expect(fetchUnits).toHaveBeenCalledWith({ q: 'e', limit: 20 });
  });

  it('reads one list on from its place, and leaves the other alone', async () => {
    vi.mocked(fetchGroups).mockResolvedValue(found([aGroup()]));
    const from = { groups: { after: 'more' }, units: 'skip' };
    expect(await findAudiences('e', from)).toMatchObject({ units: { items: [], next: null } });
    expect(fetchGroups).toHaveBeenCalledWith('q=e&cursor=more&limit=20');
    expect(fetchUnits).not.toHaveBeenCalled();
  });

  it.each([undefined, 'more', { groups: 'skip' }, { ...TOP, units: { after: 7 } }])(
    'asks nothing for places that are not ones: %j',
    async (from) => {
      expect(await findAudiences('e', from)).toEqual({ kind: 'failed' });
      expect(fetchGroups).not.toHaveBeenCalled();
      expect(fetchUnits).not.toHaveBeenCalled();
    },
  );

  it('says it failed rather than showing half of what there is', async () => {
    vi.mocked(fetchGroups).mockResolvedValue(found([aGroup()]));
    vi.mocked(fetchUnits).mockResolvedValue({ ok: false, kind: 'forbidden' });
    expect(await findAudiences('', TOP)).toEqual({ kind: 'failed' });
  });

  it('asks nothing for a search the API would refuse', async () => {
    expect(await findAudiences('x'.repeat(101), TOP)).toMatchObject({
      groups: { items: [], next: null },
      units: { items: [], next: null },
    });
    expect(fetchGroups).not.toHaveBeenCalled();
    expect(fetchUnits).not.toHaveBeenCalled();
  });
});

describe('assigning a course', () => {
  it('counts without saving', async () => {
    const counts = { people: 3, alreadyEnrolled: 1, wouldEnrol: 2 };
    vi.mocked(dryRunRule).mockResolvedValue({ ok: true, data: counts });
    expect(await countAssignment(COURSE_ID, TARGET)).toEqual({ kind: 'counted', ...counts });
    expect(createRule).not.toHaveBeenCalled();
  });

  it.each([true, false])('says whether it is new: %s', async (created) => {
    vi.mocked(createRule).mockResolvedValue({ ok: true, data: { ...aRule(), created } });
    expect(await assignCourse(COURSE_ID, TARGET)).toEqual({ kind: 'assigned', created });
  });

  it.each([
    ['a course id that is not one', 'intro', TARGET],
    ['a target that is not one', COURSE_ID, { kind: 'group', groupId: 'sales' }],
    [
      'a team without the choice about teams below',
      COURSE_ID,
      { kind: 'unit', orgUnitId: UNIT_ID },
    ],
  ])('sends nothing for %s', async (_what, courseId, target) => {
    expect(await countAssignment(courseId, target)).toMatchObject({ kind: 'failed' });
    expect(await assignCourse(courseId, target)).toMatchObject({ kind: 'failed' });
    expect(dryRunRule).not.toHaveBeenCalled();
    expect(createRule).not.toHaveBeenCalled();
  });

  it('says why when the API refuses', async () => {
    vi.mocked(createRule).mockResolvedValue({ ok: false, kind: 'not_found' });
    expect(await assignCourse(COURSE_ID, TARGET)).toEqual({ kind: 'gone' });
    vi.mocked(dryRunRule).mockResolvedValue({ ok: false, kind: 'forbidden' });
    expect(await countAssignment(COURSE_ID, TARGET)).toEqual({ kind: 'forbidden' });
  });
});

describe('taking a course from a group or team', () => {
  it('deletes the one rule', async () => {
    vi.mocked(deleteRule).mockResolvedValue({ ok: true, data: null });
    expect(await unassignCourse(COURSE_ID, RULE_ID)).toEqual({ kind: 'done' });
    expect(deleteRule).toHaveBeenCalledWith(COURSE_ID, RULE_ID);
  });

  it('sends nothing for an id that is not one, and says when it is gone', async () => {
    expect(await unassignCourse(COURSE_ID, '../../x')).toMatchObject({ kind: 'failed' });
    expect(deleteRule).not.toHaveBeenCalled();
    vi.mocked(deleteRule).mockResolvedValue({ ok: false, kind: 'not_found' });
    expect(await unassignCourse(COURSE_ID, RULE_ID)).toEqual({ kind: 'gone' });
  });
});
