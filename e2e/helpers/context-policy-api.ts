import { expect, type APIRequestContext } from '@playwright/test';
import type { PolicyControl } from '../mock-api/context-policy';
import { MOCK_API_PORT } from '../mock-api/personas';

/** Makes the mock API's context policy routes fail for one test, or work again. */
export async function controlPolicies(
  request: APIRequestContext,
  token: string,
  command: PolicyControl,
): Promise<void> {
  const response = await request.post(
    `http://localhost:${MOCK_API_PORT}/__context-policy/control`,
    { params: { token }, data: command },
  );
  expect(response.ok(), 'mock API took the command').toBe(true);
}
