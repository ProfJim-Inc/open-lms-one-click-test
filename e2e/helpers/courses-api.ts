import { expect, type APIRequestContext } from '@playwright/test';
import type { CoursesControl } from '../mock-api/admin-courses';
import { MOCK_API_PORT } from '../mock-api/personas';

const MOCK_API_URL = `http://localhost:${MOCK_API_PORT}`;

/** Makes the mock API's course routes fail for one test, or deletes a course behind its back. */
export async function controlCourses(
  request: APIRequestContext,
  token: string,
  command: CoursesControl,
): Promise<void> {
  const response = await request.post(`${MOCK_API_URL}/__courses/control`, {
    params: { token },
    data: command,
  });
  expect(response.ok(), 'mock API took the command').toBe(true);
}

/** Every course request the web app has made for one token, as "METHOD path?query". */
export async function courseRequests(request: APIRequestContext, token: string): Promise<string[]> {
  const response = await request.get(`${MOCK_API_URL}/__courses/log`, { params: { token } });
  expect(response.ok(), 'mock API answered').toBe(true);
  return ((await response.json()) as { log: string[] }).log;
}
