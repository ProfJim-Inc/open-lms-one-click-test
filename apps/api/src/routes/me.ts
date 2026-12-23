import { MeResponse } from '@open-lms/contracts';
import { type Api } from '../http/route.js';
import { shortCache, type ShortCache } from '../overview/cache.js';

// The web asks on every page. One line per person is enough for as long as a sign-in can last.
const QUIET_MS = 10 * 60 * 60 * 1000;
const MAX_PEOPLE = 1000;

export function registerMeRoutes(
  api: Api,
  told: ShortCache<void> = shortCache({ keepMs: QUIET_MS, maxEntries: MAX_PEOPLE }),
): void {
  /** Who is signed in and what they may do; the web app reads it to decide what to show. */
  api.route({
    method: 'get',
    path: '/me',
    access: 'signed-in',
    response: MeResponse,
    mcp: {
      name: 'get_current_user',
      description:
        "Get the signed-in user's name, email, organisation, roles and permissions. " +
        'Use this to check account identity or access.',
    },
    handler: async ({ principal, log }) => {
      const signIn = principal.adminNeedsCode;
      if (signIn) {
        await told.get(principal.id, () =>
          Promise.resolve(
            log({ level: 'info', msg: 'admin roles held back, two-step missing', signIn }),
          ),
        );
      }
      return principal;
    },
  });
}
