import 'server-only';
import { fetchSignInWays, type SignInWays } from './sign-in-ways';

const KEEP_MS = 60_000;

let kept: { ways: Promise<SignInWays>; until: number } | null = null;

/**
 * The ways to sign in, asked for at most once a minute. Anyone can open the sign-in page, so a
 * visit must not mean a question to Keycloak each time. No answer is kept as well, so a sign-in
 * server in trouble is left alone.
 */
export function keptSignInWays(): Promise<SignInWays> {
  const now = Date.now();
  if (kept === null || now >= kept.until) {
    kept = { ways: fetchSignInWays(), until: now + KEEP_MS };
  }
  return kept.ways;
}
