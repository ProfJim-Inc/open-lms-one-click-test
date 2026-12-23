import type { AiProviderSettings, AiProviderState } from '@open-lms/contracts';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../../test/render';
import { aiProviderAction } from '../actions';
import { ProviderSection } from '../ProviderSection';

vi.mock('../actions', () => ({ aiProviderAction: vi.fn() }));
const action = vi.mocked(aiProviderAction);

const KEY = 'test-key-0001';
const saved = {
  lastFour: '0001',
  changedAt: '2026-12-20T10:00:00.000Z',
  changedBy: 'Asha Rao',
  unreadable: false,
};
const state = (provider: AiProviderState['provider'], changes = {}): AiProviderState => ({
  provider,
  model: provider === 'azure_openai' ? '' : `${provider}-model`,
  endpoint: null,
  key: null,
  ...changes,
});
const settings = (changes: Partial<AiProviderSettings> = {}, openai = {}): AiProviderSettings => ({
  status: 'ready',
  inUse: null,
  providers: [state('openai', openai), state('anthropic'), state('google'), state('azure_openai')],
  ...changes,
});
const withKey = (changes: Partial<AiProviderSettings> = {}) =>
  settings({ inUse: 'openai', ...changes }, { key: saved });

const show = (view: AiProviderSettings | null) => renderInTheme(<ProviderSection view={view} />);
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => userEvent.click(button(name));

beforeEach(() => {
  action.mockReset();
});
afterEach(cleanup);

describe('adding a key', () => {
  it('saves it and takes it off the page', async () => {
    action.mockResolvedValue({ kind: 'saved', settings: withKey() });
    show(settings());
    const field = screen.getByLabelText('API key');
    expect(field.getAttribute('type')).toBe('password');
    expect(field.getAttribute('autocomplete')).toBe('off');
    await userEvent.type(field, KEY);
    await press('Save');
    expect(action).toHaveBeenCalledWith({
      do: 'save',
      provider: 'openai',
      body: { model: 'openai-model', key: KEY },
    });
    expect(await screen.findByText('Saved, ends in 0001')).toBeTruthy();
    expect(screen.queryByLabelText(/API key/)).toBeNull();
    expect(document.body.innerHTML).not.toContain(KEY);
  });

  it('asks for the address and deployment of Azure only', async () => {
    show(settings());
    expect(screen.queryByLabelText('Azure endpoint')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Azure OpenAI' }));
    expect(screen.getByLabelText('Azure endpoint')).toBeTruthy();
    expect(screen.getByLabelText('Deployment name')).toBeTruthy();
  });

  it('forgets a key typed for another provider', async () => {
    show(settings());
    await userEvent.type(screen.getByLabelText('API key'), KEY);
    await userEvent.click(screen.getByRole('radio', { name: 'Anthropic' }));
    expect(screen.getByLabelText<HTMLInputElement>('API key').value).toBe('');
    expect(screen.getByLabelText<HTMLInputElement>('Model').value).toBe('anthropic-model');
  });

  it('marks the field to put right and keeps what was typed', async () => {
    action.mockResolvedValue({ kind: 'invalid', fields: ['key'] });
    show(settings());
    await userEvent.type(screen.getByLabelText('API key'), 'short');
    await press('Save');
    expect(await screen.findByText(/Paste the whole key/)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('API key').value).toBe('short');
  });
});

describe('a saved key', () => {
  it('is replaced only when asked', async () => {
    show(withKey());
    expect(screen.getByText('Changed Dec 20, 2026 by Asha Rao')).toBeTruthy();
    expect(screen.queryByLabelText(/API key/)).toBeNull();
    await press('Replace');
    expect(screen.getByLabelText('New API key')).toBeTruthy();
  });

  it.each([
    ['ok', 'status', 'The key works with this model.'],
    ['key_refused', 'alert', /refused this key/],
    ['no_model_access', 'alert', /cannot use this model/],
    ['limit_reached', 'alert', /reached a limit/],
    ['unreachable', 'alert', /did not answer/],
  ] as const)('is checked, and the answer %s is said plainly', async (result, role, text) => {
    action.mockResolvedValue({ kind: 'checked', result });
    show(withKey());
    await press('Check key');
    const body = { model: 'openai-model' };
    expect(action).toHaveBeenCalledWith({ do: 'check', provider: 'openai', body });
    expect(within(screen.getByRole(role)).getByText(text)).toBeTruthy();
  });

  it('is asked for again when a new address needs it', async () => {
    action.mockResolvedValue({ kind: 'invalid', fields: ['key'] });
    show(withKey());
    expect(screen.queryByLabelText('New API key')).toBeNull();
    await press('Save');
    const field = await screen.findByLabelText('New API key');
    expect(field.getAttribute('aria-invalid')).toBe('true');
  });

  it('is removed after a question', async () => {
    action.mockResolvedValue({ kind: 'saved', settings: settings() });
    show(withKey());
    await press('Remove key');
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/AI features stop/)).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove key' }));
    expect(action).toHaveBeenCalledWith({ do: 'remove', provider: 'openai' });
    expect(await screen.findByLabelText('API key')).toBeTruthy();
  });

  it('can be put in use when another one is', async () => {
    action.mockResolvedValue({ kind: 'saved', settings: withKey() });
    const other = withKey({ inUse: 'anthropic' });
    show(other);
    expect(screen.queryByRole('button', { name: 'Use this provider' })).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'OpenAI' }));
    await press('Use this provider');
    expect(action).toHaveBeenCalledWith({ do: 'use', provider: 'openai' });
    expect(await screen.findByText('In use. Saved, ends in 0001')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Use this provider' })).toBeNull();
  });

  it('says so when it can no longer be read', () => {
    show(settings({}, { key: { ...saved, unreadable: true } }));
    expect(screen.getByText(/can no longer be read/)).toBeTruthy();
  });
});

describe('when it cannot be set up', () => {
  it.each([
    ['no_install_key', /set CONNECTOR_SECRETS_KEY/],
    ['bad_install_key', /cannot be used/],
    ['internal_only', /CONTEXT_INSTALL_MODE to connected/],
  ] as const)('says what IT has to do for %s, and offers no form', (status, text) => {
    show(settings({ status }));
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('still lets a saved key be removed', () => {
    show(withKey({ status: 'internal_only' }));
    expect(button('Remove key')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Replace' })).toBeNull();
  });

  it('says that the settings could not be read', () => {
    show(null);
    expect(screen.getByText(/could not be read/)).toBeTruthy();
  });

  it('says that an action did not work', async () => {
    action.mockRejectedValue(new Error('gone'));
    show(withKey());
    await press('Save');
    expect(within(await screen.findByRole('alert')).getByText(/did not work/)).toBeTruthy();
  });
});
