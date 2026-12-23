import { expect, type APIRequestContext } from '@playwright/test';
import type { MockAttempt } from '../mock-api/courses';
import { MOCK_API_PORT } from '../mock-api/personas';
import type { CallName } from '../mock-api/sessions';

const MOCK_API_URL = `http://localhost:${MOCK_API_PORT}`;

export type Control =
  | {
      action:
        | 'expire'
        | 'restore'
        | 'deactivate'
        | 'slow-reports'
        | 'packages-off'
        | 'paths-down'
        | 'no-skills'
        | 'no-connectors';
    }
  | {
      action:
        | 'fail-lists'
        | 'fail-profiles'
        | 'fail-outlines'
        | 'fail-reports'
        | 'fail-launches'
        | 'lose-answers'
        | 'fail-saves'
        | 'fail-names'
        | 'short-launches'
        | 'short-playback'
        | 'slow-answers';
      count: number;
    }
  | { action: 'unpublish' | 'remove' | 'replace-file'; courseId: string }
  | { action: 'remove-item'; courseId: string; itemId: string };

/** Makes something change behind the learner's back: what a test needs to go wrong. */
export async function change(
  request: APIRequestContext,
  token: string,
  control: Control,
): Promise<void> {
  const response = await request.post(`${MOCK_API_URL}/__learning/control`, {
    params: { token },
    data: control,
  });
  expect(response.ok(), 'mock API took the change').toBe(true);
}

/** Launches the course as this learner's other device would: not through this browser. */
export async function launchElsewhere(
  request: APIRequestContext,
  token: string,
  courseId: string,
): Promise<void> {
  const response = await request.post(`${MOCK_API_URL}/me/courses/${courseId}/launch`, {
    headers: { authorization: `Bearer ${token}` },
  });
  expect(response.ok(), 'mock API launched the course').toBe(true);
}

export interface Stored {
  calls: Record<CallName, number>;
  attempt: MockAttempt | null;
  completedAt: string | null;
}

/** What the mock API has stored for this test's learner and one course, or one item of it. */
export async function stored(
  request: APIRequestContext,
  token: string,
  courseId: string,
): Promise<Stored> {
  const response = await request.get(`${MOCK_API_URL}/__learning/state`, {
    params: { token, courseId },
  });
  expect(response.ok(), 'mock API answered').toBe(true);
  return (await response.json()) as Stored;
}
