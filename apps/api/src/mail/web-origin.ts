import { webAddress } from '../config.js';

type Env = Readonly<Record<string, string | undefined>>;

const SETTING = 'LMS_WEB_URL';

/**
 * The web app's public origin, which every link in a mail starts with, or undefined when
 * `LMS_WEB_URL` is not set. Read as the web app reads its own address: a bare host gets https,
 * and only the origin is kept. Anything but an http(s) address is refused, without repeating it.
 */
export function webOrigin(env: Env): string | undefined {
  // The web app also takes the address its host gives it. Here that one would be the API's.
  const value = env[SETTING]?.trim();
  if (!value) {
    return undefined;
  }
  return webAddress(SETTING, value.includes('://') ? value : `https://${value}`).origin;
}
