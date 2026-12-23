import { exportJWK, exportPKCS8, generateKeyPair } from 'jose';
import { loadLaunchKey, type LaunchKey } from '../modules/context/launch-keys.js';

export const LAUNCH_ISSUER = 'https://lms.example.test';
export const LAUNCH_KEY_ID = 'lms-2026-12';

export interface TestLaunchKey {
  key: LaunchKey;
  /** The private scalar, so a test can prove it never leaves the key. */
  privateD: string;
}

/** A fresh ES256 key, loaded the way the API loads it from env, with any other settings given. */
export async function testLaunchKey(more: Record<string, string> = {}): Promise<TestLaunchKey> {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true });
  const key = await loadLaunchKey({
    CONTEXT_LAUNCH_SIGNING_KEY: await exportPKCS8(privateKey),
    CONTEXT_LAUNCH_KEY_ID: LAUNCH_KEY_ID,
    LMS_PUBLIC_URL: LAUNCH_ISSUER,
    ...more,
  });
  if (!key) {
    throw new Error('the test launch key did not load');
  }
  return { key, privateD: (await exportJWK(privateKey)).d ?? '' };
}
