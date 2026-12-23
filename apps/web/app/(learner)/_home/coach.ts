import 'server-only';
import { cache } from 'react';
import { coachViewOf, readAiCoach } from '../../_api/ai-coach';
import { ownHost } from '../../_auth/settings';
import { isPictureAddress } from './brand';
import type { Coach } from './model';

const setting = (value: string | undefined): string | undefined => value?.trim() || undefined;

function isHttps(address: string): boolean {
  return URL.canParse(address) && new URL(address).protocol === 'https:';
}

/**
 * The coach of this install, from `LMS_COACH_URL`, `LMS_COACH_NAME` and `LMS_COACH_IMAGE`. It is the
 * same for everyone and always there. Without an https address it is not connected yet.
 */
export function coachFromSettings(): Coach {
  const address = setting(process.env.LMS_COACH_URL);
  const image = setting(process.env.LMS_COACH_IMAGE);
  return {
    name: setting(process.env.LMS_COACH_NAME) ?? 'Coach',
    image: image !== undefined && isPictureAddress(image) ? image : null,
    href: address !== undefined && isHttps(address) ? address : null,
  };
}

/** Whether an address leads to this LMS itself. Such a page must not be opened as a coach. */
export const isOwnSite = (address: string): boolean => new URL(address).host === ownHost();

/**
 * The coach of the person's organisation: what its admins set, and the install's where they set
 * nothing. Null when they switched it off, and when the API cannot answer: it may be off, or another
 * one, so the install's must not stand in for it.
 */
export const loadCoach = cache(async (): Promise<Coach | null> => {
  const answer = await readAiCoach();
  if (!answer.ok) {
    return null;
  }
  const { isOn, name, url, picture } = coachViewOf(answer.data);
  if (!isOn) {
    return null;
  }
  const install = coachFromSettings();
  return {
    name: name ?? install.name,
    image: picture ?? install.image,
    href: url !== null && isHttps(url) && !isOwnSite(url) ? url : install.href,
  };
});
