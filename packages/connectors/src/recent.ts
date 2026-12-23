import { type z } from 'zod';
import { ConnectorError } from './types.js';

const DAY_MS = 86_400_000;
const RECENT_DAYS = 90;
/** What someone worked on lately says what they do. Everything they have would only bury it. */
export const MAX_RECENT = 300;

export const recentSince = (): string => new Date(Date.now() - RECENT_DAYS * DAY_MS).toISOString();

const MEETING_DAYS = 14;
/** Two weeks back and two ahead: what someone just did, and what they can still practice for. */
export const meetingWindow = (now = Date.now()) => ({
  from: new Date(now - MEETING_DAYS * DAY_MS).toISOString(),
  to: new Date(now + MEETING_DAYS * DAY_MS).toISOString(),
});

/** Goes through a provider's pages until they end or enough was read. */
export async function* readPages<T>(
  ask: (next: string | undefined) => Promise<{ items: T[]; next?: string }>,
  most = MAX_RECENT,
): AsyncIterable<T> {
  let next: string | undefined;
  let left = most;
  do {
    const page = await ask(next);
    yield* page.items.slice(0, left);
    // Counted by page, so a provider that keeps sending empty pages cannot keep this going.
    left -= Math.max(page.items.length, 1);
    next = page.next;
  } while (next && left > 0);
}

/** The answer in the shape that is relied on, or a failure that says nothing of what it held. */
export function parsed<T>(schema: z.ZodType<T>, answer: unknown): T {
  const result = schema.safeParse(answer);
  if (!result.success) {
    throw new ConnectorError('unavailable');
  }
  return result.data;
}

/** The link, when it is an https one at one of the provider's own domains. */
export function linkAt(domains: readonly string[], text: string | undefined): string | undefined {
  const url = text && URL.canParse(text) ? new URL(text) : undefined;
  const isTheirs = domains.some(
    (domain) => url?.hostname === domain || url?.hostname.endsWith(`.${domain}`),
  );
  return url?.protocol === 'https:' && isTheirs ? url.href : undefined;
}
