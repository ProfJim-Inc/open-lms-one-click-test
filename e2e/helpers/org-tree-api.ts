import { expect, type APIRequestContext } from '@playwright/test';
import type { OrgTreeControl } from '../mock-api/org-tree';
import { MOCK_API_PORT } from '../mock-api/personas';

const MOCK_API_URL = `http://localhost:${MOCK_API_PORT}`;

/**
 * Changes what the mock API does for one signed-in test: make the tree's routes fail or answer
 * slowly, or change a unit behind the page's back, as another admin would.
 */
export async function controlOrgTree(
  request: APIRequestContext,
  token: string,
  command: OrgTreeControl,
): Promise<void> {
  const response = await request.post(`${MOCK_API_URL}/__org-tree/control`, {
    params: { token },
    data: command,
  });
  expect(response.ok(), 'mock API took the command').toBe(true);
}

/** Every request for the tree the web app has made for one token, as "METHOD path?query". */
export async function orgTreeRequests(
  request: APIRequestContext,
  token: string,
): Promise<string[]> {
  const response = await request.get(`${MOCK_API_URL}/__org-tree/log`, { params: { token } });
  expect(response.ok(), 'mock API answered').toBe(true);
  return ((await response.json()) as { log: string[] }).log;
}
