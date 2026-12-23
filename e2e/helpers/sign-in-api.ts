import { expect, type APIRequestContext } from '@playwright/test';
import { MOCK_API_PORT } from '../mock-api/personas';
import type { SignInControl } from '../mock-api/sign-in';

const MOCK_API_URL = `http://localhost:${MOCK_API_PORT}`;

/** Changes what the mock API holds for one signed-in test's sign-in settings. */
export async function controlSignIn(
  request: APIRequestContext,
  token: string,
  command: SignInControl,
): Promise<void> {
  const response = await request.post(`${MOCK_API_URL}/__sign-in/control`, {
    params: { token },
    data: command,
  });
  expect(response.ok(), 'mock API took the command').toBe(true);
}
