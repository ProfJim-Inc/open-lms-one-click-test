// @vitest-environment node
import type { ContextField } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COURSE_ID } from '../../../../../../test/courses';
import { fetchContextPolicy, saveContextPolicy } from '../../../../../_api/context-policy';
import { changeField } from '../change';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../_api/context-policy', () => ({
  fetchContextPolicy: vi.fn(),
  saveContextPolicy: vi.fn(),
}));

const policy = (allowedFields: ContextField[]) =>
  ({ ok: true, data: { itemId: COURSE_ID, allowedFields } }) as const;
const ALLOW_TEAM = { itemId: COURSE_ID, field: 'team', allow: true };
const NO_ANSWER = { ok: false, kind: 'unavailable', reason: 'network' } as const;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchContextPolicy).mockResolvedValue(policy(['role', 'deals']));
  vi.mocked(saveContextPolicy).mockImplementation(async (_id, fields) => policy(fields));
});

describe('changing one field', () => {
  it('keeps every other field as it is stored now', async () => {
    expect(await changeField(ALLOW_TEAM)).toEqual({
      kind: 'saved',
      allowed: ['role', 'deals', 'team'],
    });
    expect(await changeField({ ...ALLOW_TEAM, field: 'role', allow: false })).toEqual({
      kind: 'saved',
      allowed: ['deals'],
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/admin/courses/${COURSE_ID}`, 'layout');
  });

  it('never sends a field twice, which the API refuses', async () => {
    await changeField({ ...ALLOW_TEAM, field: 'role' });
    expect(saveContextPolicy).toHaveBeenCalledWith(COURSE_ID, ['deals', 'role']);
  });

  it.each([
    { ...ALLOW_TEAM, field: 'email' },
    { ...ALLOW_TEAM, itemId: 'nope' },
    { ...ALLOW_TEAM, allow: 'yes' },
    null,
  ])('sends nothing for input that is not a change: %o', async (input) => {
    expect(await changeField(input)).toEqual({ kind: 'failed', requestId: null });
    expect(fetchContextPolicy).not.toHaveBeenCalled();
  });
});

describe('a change that did not go through', () => {
  it('saves nothing when the list cannot be read first', async () => {
    vi.mocked(fetchContextPolicy).mockResolvedValue(NO_ANSWER);
    expect(await changeField(ALLOW_TEAM)).toEqual({ kind: 'failed', requestId: null });
    expect(saveContextPolicy).not.toHaveBeenCalled();
  });

  it('is unsure when the answer to the change was lost or could not be read', async () => {
    vi.mocked(saveContextPolicy).mockResolvedValueOnce(NO_ANSWER);
    expect(await changeField(ALLOW_TEAM)).toEqual({ kind: 'unsure' });
    const unreadable = { ok: false, kind: 'unreadable', requestId: null } as const;
    vi.mocked(saveContextPolicy).mockResolvedValueOnce(unreadable);
    expect(await changeField(ALLOW_TEAM)).toEqual({ kind: 'unsure' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('says why when the API refuses', async () => {
    vi.mocked(saveContextPolicy).mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    expect(await changeField(ALLOW_TEAM)).toEqual({ kind: 'forbidden' });
    vi.mocked(fetchContextPolicy).mockResolvedValueOnce({ ok: false, kind: 'signed_out' });
    expect(await changeField(ALLOW_TEAM)).toEqual({ kind: 'signed_out' });
    const broken = { ok: false, kind: 'error', requestId: 'req-1' } as const;
    vi.mocked(saveContextPolicy).mockResolvedValueOnce(broken);
    expect(await changeField(ALLOW_TEAM)).toEqual({ kind: 'failed', requestId: 'req-1' });
  });
});
