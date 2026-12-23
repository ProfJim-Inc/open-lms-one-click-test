import { expect, type APIRequestContext } from '@playwright/test';
import type { LibraryControl } from '../mock-api/library';
import { MOCK_API_PORT } from '../mock-api/personas';

/** Makes the mock API's library fail, empty, fill up or lose an item for one test. */
export async function controlLibrary(
  request: APIRequestContext,
  token: string,
  command: LibraryControl,
): Promise<void> {
  const response = await request.post(`http://localhost:${MOCK_API_PORT}/__library/control`, {
    params: { token },
    data: command,
  });
  expect(response.ok(), 'mock API took the command').toBe(true);
}
