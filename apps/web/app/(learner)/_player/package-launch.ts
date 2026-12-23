import type { LaunchResponse } from '@open-lms/contracts';

/** What a launch gave to open. It holds the launch's secret: never shown, kept or shared. */
export interface PackageOpening {
  url: string;
  /** Sent to the address in a form, for an outside tool; null when the address is all it takes. */
  form: Readonly<Record<string, string>> | null;
  /** Whether the frame says how it is doing, as a SCORM one does. */
  reports: boolean;
  /** It must not, or cannot, run in a frame of this page. */
  ownWindow: boolean;
  /** Milliseconds from the launch in which it can be left and still save. */
  lastsMs: number;
}

const TIME_TO_SAVE_MS = 60_000;
// The tool's own sign-in decides how long it stays open; this only ends a page left open for days.
const TOOL_LASTS_MS = 24 * 60 * 60_000;

const originOf = (address: string | null): string | null =>
  address !== null && URL.canParse(address) ? new URL(address).origin : null;

/** Content on a site of its own, not on the LMS's content origin. Sites often refuse a frame. */
function isElsewhere(launchUrl: string): boolean {
  const { origin, searchParams } = new URL(launchUrl);
  return originOf(searchParams.get('endpoint')) !== origin;
}

/** What to open for a launched package or tool; null when the course is no longer one. */
export function openingOf({ attempt, scorm, cmi5, lti }: LaunchResponse): PackageOpening | null {
  // Both times are the server's, so a device whose clock is wrong counts right too.
  const lasts = (expiresAt: string): number =>
    Date.parse(expiresAt) - Date.parse(attempt.lastActivityAt) - TIME_TO_SAVE_MS;
  if (scorm !== null) {
    const { playerUrl: url, expiresAt } = scorm;
    return { url, form: null, reports: true, ownWindow: false, lastsMs: lasts(expiresAt) };
  }
  if (cmi5 !== null) {
    const { launchUrl: url, launchMethod, expiresAt } = cmi5;
    const ownWindow = launchMethod === 'OwnWindow' || isElsewhere(url);
    return { url, form: null, reports: false, ownWindow, lastsMs: lasts(expiresAt) };
  }
  if (lti !== undefined) {
    // Never in a frame: many browsers keep a framed tool from its cookies, and then it cannot start.
    const form = { launch: lti.launchId, key: lti.startKey };
    return { url: lti.startUrl, form, reports: false, ownWindow: true, lastsMs: TOOL_LASTS_MS };
  }
  return null;
}
