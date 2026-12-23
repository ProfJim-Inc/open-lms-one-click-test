import { expect, type APIRequestContext } from '@playwright/test';
import type { PathsControl } from '../mock-api/learning-paths';
import { MOCK_API_PORT } from '../mock-api/personas';

/** Makes the mock API's learning path routes fail for one test, or work again. */
export async function failPaths(
  request: APIRequestContext,
  token: string,
  mode: PathsControl['mode'],
): Promise<void> {
  const response = await request.post(`http://localhost:${MOCK_API_PORT}/__paths/control`, {
    params: { token },
    data: { op: 'fail', mode } satisfies PathsControl,
  });
  expect(response.ok(), 'mock API took the command').toBe(true);
}
