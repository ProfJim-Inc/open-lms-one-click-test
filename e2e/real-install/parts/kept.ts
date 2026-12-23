import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Browser, type Page } from '@playwright/test';
import { browserFor, enterCode, FIRST_ADMIN } from './people';

const STATE = join(tmpdir(), 'lms-admin-state.json');
const SECRET = join(tmpdir(), 'lms-admin-secret');
const API = 'http://localhost:4000';

/** Lets the files after this one work as the admin, also when a failed test started a new worker. */
export async function keepAdmin(page: Page, secret: string): Promise<void> {
  await page.context().storageState({ path: STATE });
  writeFileSync(SECRET, secret, { mode: 0o600 });
}

/** The admin in a new window. Keycloak still knows them, or asks for one more code. */
export async function adminAgain(browser: Browser): Promise<Page> {
  expect(existsSync(STATE), 'the first admin came in').toBe(true);
  const page = await browserFor(browser, FIRST_ADMIN, { storageState: STATE });
  await page.goto('/auth/sign-in?returnTo=/admin/courses');
  if (await page.locator('input[name=otp]').isVisible()) {
    await enterCode(page, readFileSync(SECRET, 'utf8'));
  }
  await expect(page).toHaveURL('/admin/courses');
  await page.context().storageState({ path: STATE });
  return page;
}

async function tokenOf(page: Page): Promise<string> {
  const jar = await page.context().cookies();
  const part = (name: string) => jar.find((cookie) => cookie.name === name)?.value ?? '';
  return part('lms_access_token') + part('lms_access_token.1');
}

/** Asks the API as this person, for what no page can do yet. */
export async function ask<Answer>(
  page: Page,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH',
  path: string,
  body?: unknown,
): Promise<Answer> {
  // A page renews the token when it is about to end.
  await page.goto('/admin/courses');
  const answer = await fetch(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await tokenOf(page)}`,
      'content-type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await answer.text();
  expect(answer.ok, `${method} ${path}: ${answer.status} ${text}`).toBe(true);
  return JSON.parse(text) as Answer;
}

interface Modules {
  courseId: string;
  revision: number;
  canChange: boolean;
  modules: { id: string; title: string | null; items: { id: string; title: string }[] }[];
}

export const modulesOf = (page: Page, courseId: string): Promise<Modules> =>
  ask<Modules>(page, 'GET', `/courses/${courseId}/modules`);
