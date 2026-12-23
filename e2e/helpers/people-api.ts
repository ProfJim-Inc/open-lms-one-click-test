import { expect, type APIRequestContext } from '@playwright/test';
import type { PeopleControl } from '../mock-api/people';
import { MOCK_API_PORT } from '../mock-api/personas';

const MOCK_API_URL = `http://localhost:${MOCK_API_PORT}`;

/**
 * Changes what the mock API does for one signed-in test: make its people routes fail or answer
 * slowly, or change a person behind the page's back, as another admin would.
 */
export async function controlPeople(
  request: APIRequestContext,
  token: string,
  command: PeopleControl,
): Promise<void> {
  const response = await request.post(`${MOCK_API_URL}/__people/control`, {
    params: { token },
    data: command,
  });
  expect(response.ok(), 'mock API took the command').toBe(true);
}

/** Every people request the web app has made for one token, as "METHOD path?query". */
export async function peopleRequests(request: APIRequestContext, token: string): Promise<string[]> {
  const response = await request.get(`${MOCK_API_URL}/__people/log`, { params: { token } });
  expect(response.ok(), 'mock API answered').toBe(true);
  return ((await response.json()) as { log: string[] }).log;
}

/** A page position past everyone: what a stale link to a page that no longer exists looks like. */
export const CURSOR_PAST_THE_END = Buffer.from(
  JSON.stringify(['zzzz', 'ffffffff-ffff-4fff-8fff-ffffffffffff']),
).toString('base64url');
