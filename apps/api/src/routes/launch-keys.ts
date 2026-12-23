import { type Api } from '../http/route.js';
import { LaunchKeySet, type LaunchKey } from '../modules/context/launch-keys.js';

// Verifiers cache the set and refetch it on an unknown key id, so an hour costs nothing on rotation.
const CACHE = 'public, max-age=3600';

/** Registered only when a launch signing key is set; without one there is nothing to verify. */
export function registerLaunchKeyRoutes(api: Api, key: LaunchKey): void {
  /** The public half of the launch key, for coaches and roleplays to check a signed packet. */
  api.route({
    method: 'get',
    path: '/.well-known/jwks.json',
    access: 'public',
    response: LaunchKeySet,
    cacheControl: CACHE,
    handler: () => key.publicKeys,
  });
}
