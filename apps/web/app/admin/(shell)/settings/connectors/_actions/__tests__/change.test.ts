import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiFailure } from '../../../../../../_api/admin-call';
import { removeConnectorApp, saveConnectorApp } from '../../../../../../_api/connector-apps';
import { turnOff, turnOn } from '../change';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../../_api/connector-apps', () => ({
  saveConnectorApp: vi.fn(),
  removeConnectorApp: vi.fn(),
}));

const APP = { clientId: 'client', clientSecret: 'word' };
const SAVED_AT = '2026-12-01T09:00:00.000Z';
const DONE = { ok: true, data: null } as const;
const no = (failure: ApiFailure) => ({ ok: false as const, ...failure });

beforeEach(() => {
  vi.mocked(revalidatePath).mockReset();
  vi.mocked(saveConnectorApp).mockReset().mockResolvedValue(DONE);
  vi.mocked(removeConnectorApp).mockReset().mockResolvedValue(DONE);
});

describe('turning a connector on', () => {
  it('saves the app and shows the page fresh', async () => {
    expect(await turnOn('google_drive', null, APP)).toEqual({ kind: 'done' });
    expect(saveConnectorApp).toHaveBeenCalledWith('google_drive', null, APP);
    expect(revalidatePath).toHaveBeenCalled();
  });

  it.each([
    [{ clientId: '', clientSecret: 'word' }],
    [{ clientId: 'two words', clientSecret: 'word' }],
    [{ ...APP, more: true }],
    [null],
  ])('sends nothing for %j', async (app) => {
    expect(await turnOn('google_drive', null, app)).toEqual({ kind: 'invalid' });
    expect(saveConnectorApp).not.toHaveBeenCalled();
  });

  it.each<[ApiFailure, string]>([
    [{ kind: 'forbidden' }, 'refused'],
    [{ kind: 'signed_out' }, 'signed_out'],
    [{ kind: 'invalid', paths: [] }, 'invalid'],
    [{ kind: 'unavailable', reason: 'network' }, 'unreachable'],
    [{ kind: 'unavailable', reason: 'auth' }, 'failed'],
    [{ kind: 'unreadable', requestId: null }, 'unreachable'],
    [{ kind: 'conflict' }, 'changed'],
    [{ kind: 'not_found' }, 'changed'],
    [{ kind: 'too_broad' }, 'failed'],
    [{ kind: 'error', requestId: null }, 'unreachable'],
  ])('answers %j with "%s"', async (failure, kind) => {
    vi.mocked(saveConnectorApp).mockResolvedValue(no(failure));
    expect(await turnOn('google_drive', null, APP)).toEqual({ kind });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe('turning a connector off', () => {
  it('removes the app the page showed, and says so when it is not there any more', async () => {
    expect(await turnOff('google_drive', SAVED_AT)).toEqual({ kind: 'done' });
    expect(removeConnectorApp).toHaveBeenCalledWith('google_drive', SAVED_AT);
    vi.mocked(removeConnectorApp).mockResolvedValue(no({ kind: 'not_found' }));
    expect(await turnOff('google_drive', SAVED_AT)).toEqual({ kind: 'changed' });
    expect(revalidatePath).toHaveBeenCalledTimes(1);
  });

  it('sends nothing for a time it cannot read', async () => {
    expect(await turnOff('google_drive', 'yesterday')).toEqual({ kind: 'failed' });
    expect(await turnOn('google_drive', 7, APP)).toEqual({ kind: 'failed' });
    expect(removeConnectorApp).not.toHaveBeenCalled();
    expect(saveConnectorApp).not.toHaveBeenCalled();
  });
});

it.each(['../me', '', 7])('never puts %j in an address', async (provider) => {
  expect(await turnOn(provider, null, APP)).toEqual({ kind: 'failed' });
  expect(await turnOff(provider, SAVED_AT)).toEqual({ kind: 'failed' });
  expect(saveConnectorApp).not.toHaveBeenCalled();
  expect(removeConnectorApp).not.toHaveBeenCalled();
});
