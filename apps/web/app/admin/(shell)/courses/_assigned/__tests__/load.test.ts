// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COURSE_ID } from '../../../../../../test/courses';
import { aRule, RULE_ID, UNIT_ID } from '../../../../../../test/enrolment-rules';
import { fetchRules } from '../../../../../_api/enrolment-rules';
import { loadAssigned } from '../load';

vi.mock('../../../../../_api/enrolment-rules', () => ({ fetchRules: vi.fn() }));

const api = vi.mocked(fetchRules);
const unit = (id: string, includeDescendants: boolean) =>
  aRule({ id, target: { kind: 'unit', orgUnitId: UNIT_ID, name: 'Sales', includeDescendants } });

beforeEach(() => api.mockReset());

describe('the groups and teams a course is assigned to', () => {
  it('says what each one is, newest first', async () => {
    const items = [aRule(), unit('u1', true), unit('u2', false)];
    items.push(aRule({ id: 'all', target: { kind: 'organisation' } }));
    api.mockResolvedValue({ ok: true, data: { items, nextCursor: null } });
    expect(await loadAssigned(COURSE_ID)).toEqual({
      kind: 'assigned',
      more: false,
      rows: [
        { id: 'all', name: 'Everyone', caption: 'All people in your organisation' },
        { id: 'u2', name: 'Sales', caption: 'Team, without the teams below it' },
        { id: 'u1', name: 'Sales', caption: 'Team, with the teams below it' },
        { id: RULE_ID, name: 'Field sales', caption: 'Group' },
      ],
    });
  });

  it('reads page after page until there are no more', async () => {
    api.mockResolvedValueOnce({ ok: true, data: { items: [aRule()], nextCursor: 'n1' } });
    api.mockResolvedValueOnce({ ok: true, data: { items: [unit('u1', true)], nextCursor: null } });
    expect(await loadAssigned(COURSE_ID)).toMatchObject({ more: false, rows: [{}, {}] });
    expect(api.mock.calls.map(([, query]) => query)).toEqual(['limit=100', 'limit=100&cursor=n1']);
  });

  it('stops asking at some point, and says there are more', async () => {
    api.mockResolvedValue({ ok: true, data: { items: [aRule()], nextCursor: 'again' } });
    expect(await loadAssigned(COURSE_ID)).toMatchObject({ more: true });
    expect(api).toHaveBeenCalledTimes(50);
  });

  it('says a course that is gone is missing, and a refusal is a problem', async () => {
    api.mockResolvedValueOnce({ ok: false, kind: 'not_found' });
    expect(await loadAssigned(COURSE_ID)).toEqual({ kind: 'missing' });
    api.mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    expect(await loadAssigned(COURSE_ID)).toEqual({
      kind: 'problem',
      problem: { kind: 'forbidden' },
    });
  });
});
