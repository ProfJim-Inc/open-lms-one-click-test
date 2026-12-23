// @vitest-environment node
import type { ContextField, Permission } from '@open-lms/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aCoach, aCourse, aRoleplay, COURSE_ID } from '../../../../../../test/courses';
import { fetchContextPolicy } from '../../../../../_api/context-policy';
import { loadCourse } from '../../../../../_api/courses';
import { loadMayRead, loadMayReadPage } from '../load';

vi.mock('../../../../../_api/context-policy', () => ({ fetchContextPolicy: vi.fn() }));
vi.mock('../../../../../_api/courses', () => ({ loadCourse: vi.fn() }));

const MAY: Permission[] = ['context.manage', 'courses.manage'];
const policy = (allowedFields: ContextField[]) =>
  ({ ok: true, data: { itemId: COURSE_ID, allowedFields } }) as const;
const BROKEN = { ok: false, kind: 'error', requestId: 'req-1' } as const;

beforeEach(() => vi.resetAllMocks());

describe('the row on the course page', () => {
  it('has what a coach may read', async () => {
    vi.mocked(fetchContextPolicy).mockResolvedValue(policy(['role']));
    expect(await loadMayRead(aCoach(), MAY)).toMatchObject({
      kind: 'item',
      item: { id: COURSE_ID, kind: 'coach', allowed: ['role'] },
    });
  });

  it('is left out, and nothing is asked, for another course or a person who may not decide', async () => {
    expect(await loadMayRead(aCourse(), MAY)).toBeNull();
    expect(await loadMayRead(aCoach(), ['courses.manage'])).toBeNull();
    expect(fetchContextPolicy).not.toHaveBeenCalled();
  });

  it('is a problem when the policy cannot be read, never "nothing shared"', async () => {
    vi.mocked(fetchContextPolicy).mockResolvedValue(BROKEN);
    expect(await loadMayRead(aCoach(), MAY)).toMatchObject({ kind: 'problem' });
  });
});

describe('the page with the switches', () => {
  it('is given with what the roleplay may read', async () => {
    vi.mocked(loadCourse).mockResolvedValue({ ok: true, data: aRoleplay() });
    vi.mocked(fetchContextPolicy).mockResolvedValue(policy(['team']));
    expect(await loadMayReadPage(COURSE_ID)).toEqual({
      kind: 'item',
      item: { id: COURSE_ID, title: 'A hard renewal call', kind: 'roleplay', allowed: ['team'] },
    });
  });

  it('is missing for a bad address, a deleted course and a course that is neither', async () => {
    expect(await loadMayReadPage('nope')).toEqual({ kind: 'missing' });
    vi.mocked(loadCourse).mockResolvedValueOnce({ ok: false, kind: 'not_found' });
    expect(await loadMayReadPage(COURSE_ID)).toEqual({ kind: 'missing' });
    vi.mocked(loadCourse).mockResolvedValueOnce({ ok: true, data: aCourse() });
    expect(await loadMayReadPage(COURSE_ID)).toEqual({ kind: 'missing' });
    expect(fetchContextPolicy).not.toHaveBeenCalled();
  });

  it('is a problem when the course or its policy cannot be read', async () => {
    vi.mocked(loadCourse).mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    expect(await loadMayReadPage(COURSE_ID)).toMatchObject({ problem: { kind: 'forbidden' } });
    vi.mocked(loadCourse).mockResolvedValueOnce({ ok: true, data: aCoach() });
    vi.mocked(fetchContextPolicy).mockResolvedValueOnce(BROKEN);
    expect(await loadMayReadPage(COURSE_ID)).toMatchObject({ problem: { kind: 'error' } });
  });
});
