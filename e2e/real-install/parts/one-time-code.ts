import { createHmac } from 'node:crypto';
import type { Page } from '@playwright/test';

const PERIOD = 30_000;
const DIGITS = 1_000_000;

/** RFC 6238 with SHA1 and six digits, as an authenticator app works it out. */
function codeAt(secret: string, at: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / PERIOD)));
  const digest = createHmac('sha1', secret).update(counter).digest();
  const offset = (digest.at(-1) ?? 0) & 15;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % DIGITS;
  return String(code).padStart(6, '0');
}

/** Waits for the next code: Keycloak takes each one only once. */
export async function freshCode(page: Page, secret: string): Promise<string> {
  await page.waitForTimeout(PERIOD - (Date.now() % PERIOD) + 1500);
  return codeAt(secret, Date.now());
}
