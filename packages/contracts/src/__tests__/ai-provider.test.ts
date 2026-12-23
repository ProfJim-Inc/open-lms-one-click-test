import { describe, expect, it } from 'vitest';
import { AI_PROVIDERS, AI_PROVIDER_NAMES, AiProviderBody, azureEndpointOf } from '../index.js';

describe('the address of an Azure OpenAI resource', () => {
  it.each([
    ['https://acme-1.openai.azure.com', 'https://acme-1.openai.azure.com'],
    [' https://ACME.openai.azure.com/openai/v1/ ', 'https://acme.openai.azure.com'],
    ['https://acme.cognitiveservices.azure.com/?a=1', 'https://acme.cognitiveservices.azure.com'],
  ])('is kept as its origin: %s', (given, origin) => {
    expect(azureEndpointOf(given)).toBe(origin);
  });

  it.each([
    '',
    'acme.openai.azure.com',
    'http://acme.openai.azure.com',
    'https://openai.azure.com',
    'https://a.b.openai.azure.com',
    'https://acme.openai.azure.com.example.test',
    'https://example.test/acme.openai.azure.com',
    'https://acme.openai.azure.com@example.test',
    'https://user:pass@acme.openai.azure.com',
    'https://acme.openai.azure.com:8443',
    'https://169.254.169.254',
    'https://localhost',
  ])('is refused anywhere else: %s', (given) => {
    expect(azureEndpointOf(given)).toBeUndefined();
    expect(AiProviderBody.safeParse({ model: 'm', endpoint: given }).success).toBe(false);
  });
});

describe('what is saved', () => {
  it('needs a model, and a key only when it changes', () => {
    expect(AiProviderBody.parse({ model: ' gpt-x ' })).toEqual({ model: 'gpt-x' });
    expect(AiProviderBody.safeParse({ key: 'test-key-0001' }).success).toBe(false);
  });

  it.each(['', 'two words', '../x', 'a\nb', 'x'.repeat(129)])('refuses the model %j', (model) => {
    expect(AiProviderBody.safeParse({ model }).success).toBe(false);
  });

  it.each(['', 'short', 'two words of key', 'test-key\r\nx: 1', 'x'.repeat(1001)])(
    'refuses the key %j',
    (key) => {
      expect(AiProviderBody.safeParse({ model: 'm', key }).success).toBe(false);
    },
  );

  it('refuses a field it does not know', () => {
    expect(AiProviderBody.safeParse({ model: 'm', url: 'https://example.test' }).success).toBe(
      false,
    );
  });
});

it('has a name for every provider', () => {
  expect(Object.keys(AI_PROVIDER_NAMES)).toEqual([...AI_PROVIDERS]);
});
