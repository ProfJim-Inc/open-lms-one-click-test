import { describe, expect, it } from 'vitest';
import { providerDetail, providerLabel } from '../providers';

describe('the name of a provider', () => {
  it.each([
    ['an AI provider', 'azure_openai', 'Azure OpenAI', 'Provider: Azure OpenAI'],
    ['a connector', 'google_drive', 'Google Drive', 'Connector: Google Drive'],
  ])('is the one people know, for %s', (_what, id, label, detail) => {
    expect(providerLabel(id)).toBe(label);
    expect(providerDetail(id)).toBe(detail);
  });

  it('is its id when nobody gave it a name', () => {
    expect(providerLabel('new_one')).toBe('new_one');
  });
});
