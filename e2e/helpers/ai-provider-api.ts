import { expect, type APIRequestContext } from '@playwright/test';
import type { AiProviderControl } from '../mock-api/ai-provider';
import { MOCK_API_PORT } from '../mock-api/personas';

/** Sets how the mock install stands for one test: ready, internal only, or without its key. */
export async function controlAiProviders(
  request: APIRequestContext,
  token: string,
  command: AiProviderControl,
): Promise<void> {
  const response = await request.post(`http://localhost:${MOCK_API_PORT}/__ai-provider/control`, {
    params: { token },
    data: command,
  });
  expect(response.ok(), 'mock API took the command').toBe(true);
}
