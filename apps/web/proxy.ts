import type { NextRequest } from 'next/server';
import { renewSession } from './app/_auth/renew';
import { markAdminHome } from './app/admin/_guard/admin-home-request';

/** Keeps a signed-in person signed in while they use the app (see app/_auth/renew.ts). */
export function proxy(request: NextRequest) {
  markAdminHome(request);
  return renewSession(request);
}

// Not for static files, the health check, or the sign-in routes, which set the cookies themselves.
// Nor for the routes that pass a file on: with a proxy in front, Next.js reads a request's body
// before the route does and cuts it off at 10 MB. They renew the session with `streamToken`.
// Nor for a video being watched, asked for in many parts: its address is enough without a sign-in.
export const config = {
  matcher: ['/((?!_next/|health$|auth/|learner-api/media/|admin-api/.*/(?:parts|package)/).*)'],
};
