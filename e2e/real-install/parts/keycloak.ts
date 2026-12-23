import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import type { Someone } from './people';

const KEYCLOAK = 'http://localhost:8080';
const ROOT = fileURLToPath(new URL('../../..', import.meta.url));

async function adminToken(): Promise<string> {
  const form = new URLSearchParams({
    client_id: 'admin-cli',
    grant_type: 'password',
    username: 'admin',
    password: process.env.KEYCLOAK_ADMIN_PASSWORD ?? '',
  });
  const answer = await fetch(`${KEYCLOAK}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    body: form,
  });
  expect(answer.ok, `Keycloak admin sign-in: ${answer.status}`).toBe(true);
  return ((await answer.json()) as { access_token: string }).access_token;
}

async function call(path: string, body?: unknown): Promise<Response> {
  const answer = await fetch(`${KEYCLOAK}/admin/realms/lms${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: `Bearer ${await adminToken()}`,
      'content-type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  expect(answer.ok, `Keycloak ${path}: ${answer.status}`).toBe(true);
  return answer;
}

/** The installer's own command for the first admin. It prints the temporary password once. */
export function createFirstAdmin(): string {
  const printed = execFileSync('bash', ['scripts/first-admin.sh'], { cwd: ROOT, encoding: 'utf8' });
  const password = /Temporary password: +(\S+)/.exec(printed)?.[1] ?? '';
  expect(password.length, 'the command prints a temporary password').toBeGreaterThan(0);
  return password;
}

/** An account with a password, as an installer makes one in Keycloak's console. */
export async function createSignIn({ email, first, last }: Someone): Promise<void> {
  await call('/users', {
    username: email,
    email,
    emailVerified: true,
    enabled: true,
    firstName: first,
    lastName: last,
    credentials: [{ type: 'password', value: process.env.PERSON_PASSWORD ?? '', temporary: false }],
  });
}

/** The role that makes Keycloak ask for a one-time code. */
export async function askForCode({ email }: Someone): Promise<void> {
  const query = new URLSearchParams({ email, exact: 'true' }).toString();
  const [user] = (await (await call(`/users?${query}`)).json()) as { id: string }[];
  expect(user, `${email} has a Keycloak account`).toBeDefined();
  const role: unknown = await (await call('/roles/lms-admin')).json();
  await call(`/users/${user?.id ?? ''}/role-mappings/realm`, [role]);
}
