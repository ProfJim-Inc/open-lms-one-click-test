import process from 'node:process';
import { expect, type APIRequestContext } from '@playwright/test';
import { MOCK_API_PORT } from '../mock-api/personas';

const MOCK_API_URL = `http://localhost:${MOCK_API_PORT}`;

/** True against a deployed app: no mock API runs then, so tests that sign in cannot. */
export const noMockApi = !!process.env.E2E_BASE_URL;

/** How many times the web app has asked the mock API "who is this?" for one token. */
export async function meCalls(request: APIRequestContext, token: string): Promise<number> {
  const response = await request.get(`${MOCK_API_URL}/__calls`, { params: { token } });
  expect(response.ok(), 'mock API answered').toBe(true);
  return ((await response.json()) as { me: number }).me;
}

/** Turns MCP off for everyone in the organisation of this person, as an admin would. */
export async function turnMcpOff(request: APIRequestContext, token: string): Promise<void> {
  const [, run = ''] = token.split('~');
  const response = await request.patch(`${MOCK_API_URL}/admin/mcp`, {
    headers: { authorization: `Bearer it-admin~${run}` },
    data: { version: 0, enabled: false },
  });
  expect(response.ok(), 'mock API took the change').toBe(true);
}
