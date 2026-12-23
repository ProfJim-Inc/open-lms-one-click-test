import 'server-only';
import { NextResponse } from 'next/server';

export const PROBLEM_PATH = '/auth/problem';
export type SignInProblem = 'failed' | 'unavailable' | 'not_configured';

const SEE_OTHER = 303;

// Never stored: these answers carry cookies and codes.
const PRIVATE = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };

/** Sends the browser on with a GET. */
export function sendTo(location: string): NextResponse {
  return new NextResponse(null, { status: SEE_OTHER, headers: { location, ...PRIVATE } });
}

const escaped = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/**
 * Sends the browser on with a POST: what is in the address, and `more`, go in the body. For what
 * must not end up in an address, because servers write those to their logs.
 */
export function postTo(location: string, more: Record<string, string>): NextResponse {
  const { origin, pathname, searchParams } = new URL(location);
  const fields = [...searchParams, ...Object.entries(more)]
    .map(
      ([name, value]) => `<input type="hidden" name="${escaped(name)}" value="${escaped(value)}">`,
    )
    .join('');
  const page = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Sign in</title>
<form method="post" action="${escaped(origin + pathname)}">${fields}<noscript><button>Continue</button></noscript></form>
<script>document.forms[0].submit()</script></html>`;
  return new NextResponse(page, {
    headers: { 'content-type': 'text/html; charset=utf-8', ...PRIVATE },
  });
}

export const sendToProblem = (problem: SignInProblem): NextResponse =>
  sendTo(`${PROBLEM_PATH}?reason=${problem}`);
