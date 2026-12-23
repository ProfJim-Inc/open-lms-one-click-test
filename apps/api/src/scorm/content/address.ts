import { type Request } from 'express';
import { type ScormAddress } from '@open-lms/db';
import { hostOf } from './by-host.js';
import { type ContentSettings, packageOf, separatesPackages } from './settings.js';
import { hashOfSent } from './token.js';

/**
 * The launch a request's address names, or undefined when it cannot be one. With a host name for
 * each package, a launch is only found on its own package's: on another's, its scripts would run
 * with that package's stored data in reach.
 */
export function addressOf(settings: ContentSettings, req: Request): ScormAddress | undefined {
  const tokenHash = hashOfSent(req.params.token);
  const packageId = packageOf(settings, hostOf(req));
  if (tokenHash === undefined || (separatesPackages(settings) && packageId === undefined)) {
    return undefined;
  }
  return { tokenHash, packageId };
}
