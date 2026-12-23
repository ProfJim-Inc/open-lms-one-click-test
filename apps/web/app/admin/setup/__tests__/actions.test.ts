// @vitest-environment node
import { revalidatePath } from 'next/cache';
import { beforeEach, expect, it, vi } from 'vitest';
import { personWith, signedInAs } from '../../../../test/me';
import type { ApiFailure } from '../../../_api/admin-call';
import { loadMe } from '../../../_api/me';
import { putSetup } from '../../../_api/setup';
import { saveSetup } from '../actions';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../_api/setup', () => ({ putSetup: vi.fn() }));

const { organisationId } = personWith();
const input = {
  name: 'North School',
  choices: { signIn: 'google', people: 'csv', content: 'upload' },
  version: 7,
} as const;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(loadMe).mockResolvedValue(signedInAs('it_admin'));
});

it('checks permission and the organisation again before saving a draft', async () => {
  vi.mocked(loadMe).mockResolvedValueOnce(signedInAs('admin'));
  expect(await saveSetup(organisationId, input)).toEqual({ kind: 'refused' });
  expect(await saveSetup('different', input)).toEqual({ kind: 'refused' });
  expect(putSetup).not.toHaveBeenCalled();
});

it.each([
  { ...input, version: -1 },
  { ...input, logo: 'extra' },
  { ...input, choices: { ...input.choices, signIn: 'code' } },
  { ...input, choices: { ...input.choices, content: 'other' } },
  null,
])('rejects a malformed action without sending it to the API (%j)', async (invalid) => {
  expect(await saveSetup(organisationId, invalid)).toEqual({ kind: 'failed' });
  expect(putSetup).not.toHaveBeenCalled();
});

it.each(['  ', 'a'.repeat(81), 'school\t', '\ud800'])(
  'flags an invalid name (%j)',
  async (name) => {
    expect(await saveSetup(organisationId, { ...input, name })).toEqual({ kind: 'name' });
    expect(putSetup).not.toHaveBeenCalled();
  },
);

it('sends the trimmed name and original version, then refreshes setup and home', async () => {
  const setup = { ...input, version: 8, completedAt: '2026-12-22T10:00:00Z' };
  vi.mocked(putSetup).mockResolvedValue({ ok: true, data: setup });
  expect(await saveSetup(organisationId, { ...input, name: ' North School ' })).toEqual({
    kind: 'saved',
    setup,
  });
  expect(putSetup).toHaveBeenCalledWith(input);
  expect(revalidatePath).toHaveBeenCalledWith('/admin');
  expect(revalidatePath).toHaveBeenCalledWith('/admin/setup');
});

it.each<[ApiFailure, string]>([
  [{ kind: 'invalid', paths: ['body.name'] }, 'name'],
  [{ kind: 'invalid', paths: ['body.choices'] }, 'failed'],
  [{ kind: 'conflict' }, 'conflict'],
  [{ kind: 'signed_out' }, 'refused'],
  [{ kind: 'forbidden' }, 'refused'],
  [{ kind: 'account', state: 'deactivated' }, 'refused'],
  [{ kind: 'unavailable', reason: 'network' }, 'failed'],
  [{ kind: 'unreadable', requestId: 'req-9' }, 'failed'],
])('reports a refusal (%j) without revalidating the draft', async (failure, kind) => {
  vi.mocked(putSetup).mockResolvedValue({ ok: false, ...failure });
  expect(await saveSetup(organisationId, input)).toEqual({ kind });
  expect(revalidatePath).not.toHaveBeenCalled();
});

it.each([
  { ...input, completedAt: null },
  { ...input, completedAt: '2026-12-22T10:00:00Z', choices: null },
])('keeps the draft if a successful PUT does not confirm completion (%j)', async (data) => {
  vi.mocked(putSetup).mockResolvedValue({ ok: true, data });
  expect(await saveSetup(organisationId, input)).toEqual({ kind: 'failed' });
  expect(revalidatePath).not.toHaveBeenCalled();
});
