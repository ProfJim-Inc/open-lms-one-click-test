import type { AiProviderSettings } from '@open-lms/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../../../../../_api/ai-provider';
import { runAiProvider } from '../change';
import { loadAiProviders } from '../load';

const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('../../../../../../_api/ai-provider');

const settings: AiProviderSettings = { status: 'ready', inUse: null, providers: [] };
const ok = { ok: true, data: settings } as const;
const body = { model: 'm1', key: 'test-key-0001' };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.saveAiProvider).mockResolvedValue(ok);
  vi.mocked(api.chooseAiProvider).mockResolvedValue(ok);
  vi.mocked(api.removeAiProvider).mockResolvedValue(ok);
  vi.mocked(api.fetchAiProviders).mockResolvedValue(ok);
});

describe('an action of the section', () => {
  it('saves, chooses and removes, and draws the page again', async () => {
    const saved = { kind: 'saved', settings };
    expect(await runAiProvider({ do: 'save', provider: 'openai', body })).toEqual(saved);
    expect(await runAiProvider({ do: 'use', provider: 'google' })).toEqual(saved);
    expect(await runAiProvider({ do: 'remove', provider: 'anthropic' })).toEqual(saved);
    expect(api.saveAiProvider).toHaveBeenCalledWith('openai', body);
    expect(api.chooseAiProvider).toHaveBeenCalledWith('google');
    expect(api.removeAiProvider).toHaveBeenCalledWith('anthropic');
    expect(revalidatePath).toHaveBeenCalledTimes(3);
  });

  it('checks without drawing the page again', async () => {
    const data = { result: 'key_refused' } as const;
    vi.mocked(api.checkAiProvider).mockResolvedValue({ ok: true, data });
    const answer = await runAiProvider({ do: 'check', provider: 'openai', body });
    expect(answer).toEqual({ kind: 'checked', result: 'key_refused' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('names the fields that are wrong, before and after asking the API', async () => {
    const short = { do: 'save', provider: 'openai', body: { model: 'a b', key: 'x' } };
    expect(await runAiProvider(short)).toEqual({ kind: 'invalid', fields: ['key', 'model'] });
    expect(api.saveAiProvider).not.toHaveBeenCalled();
    vi.mocked(api.saveAiProvider).mockResolvedValue({
      ok: false,
      kind: 'invalid',
      paths: ['body.key'],
    });
    expect(await runAiProvider({ do: 'save', provider: 'openai', body })).toEqual({
      kind: 'invalid',
      fields: ['key'],
    });
  });

  it.each([null, {}, { do: 'other', provider: 'openai' }, { do: 'use', provider: '../people' }])(
    'does nothing with %o',
    async (input) => {
      expect(await runAiProvider(input)).toEqual({ kind: 'invalid', fields: [] });
      expect(api.chooseAiProvider).not.toHaveBeenCalled();
    },
  );

  it.each([
    [{ kind: 'forbidden' }, 'refused'],
    [{ kind: 'signed_out' }, 'refused'],
    [{ kind: 'conflict' }, 'stale'],
    [{ kind: 'not_found' }, 'stale'],
    [{ kind: 'unavailable', reason: 'network' }, 'failed'],
  ] as const)('says %o as %s', async (failure, kind) => {
    vi.mocked(api.chooseAiProvider).mockResolvedValue({ ok: false, ...failure });
    expect(await runAiProvider({ do: 'use', provider: 'openai' })).toEqual({ kind });
  });
});

describe('reading the settings', () => {
  it('tells a failure to read them apart from settings', async () => {
    expect(await loadAiProviders()).toEqual(settings);
    vi.mocked(api.fetchAiProviders).mockResolvedValue({ ok: false, kind: 'forbidden' });
    expect(await loadAiProviders()).toBeNull();
  });
});
