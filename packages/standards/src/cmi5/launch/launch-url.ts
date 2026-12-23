import { isUuid } from '../../xapi/formats/identifiers.js';
import { isIri, isWebUrl } from '../../xapi/formats/iri.js';
import { collidingNames } from '../course/location.js';
import { type Cmi5Actor, checkCmi5Actor } from './actor.js';
import { refuse } from './input.js';

export interface Cmi5LaunchUrlInput {
  /** The absolute address the AU's content is served from (the package href resolved by the caller). */
  auUrl: string;
  /** The base endpoint of the LMS's xAPI listener (8.1.1). */
  endpoint: string;
  /** The one-time URL the AU posts to for its token (8.1.2, 8.2). */
  fetch: string;
  actor: Cmi5Actor;
  registration: string;
  activityId: string;
}

function checkInput(input: Cmi5LaunchUrlInput): void {
  if (!isWebUrl(input.auUrl)) {
    refuse(`The AU url "${input.auUrl}" must be an absolute http or https URL.`);
  }
  if (!isWebUrl(input.endpoint)) {
    refuse('The endpoint must be an absolute http or https URL (8.1.1).');
  }
  if (!isWebUrl(input.fetch)) {
    refuse('The fetch URL must be an absolute http or https URL (8.1.2).');
  }
  const actorProblem = checkCmi5Actor(input.actor);
  if (actorProblem !== undefined) {
    refuse(`The actor cannot be used: ${actorProblem}`);
  }
  if (!isUuid(input.registration)) {
    refuse('The registration must be a UUID (8.1.4).');
  }
  if (!isIri(input.activityId)) {
    refuse('The activityId must be an IRI (8.1.5).');
  }
  const colliding = collidingNames(input.auUrl);
  if (colliding.length > 0) {
    refuse(`The AU url already uses ${colliding.join(', ')}, which cmi5 adds at launch (8.1).`);
  }
}

/**
 * The URL that launches an AU (8.1): its own url, query and fragment kept, with the five cmi5 names
 * added, each value URL-encoded. The actor is written with its account only.
 */
export function buildCmi5LaunchUrl(input: Cmi5LaunchUrlInput): string {
  checkInput(input);
  const hash = input.auUrl.indexOf('#');
  const address = hash === -1 ? input.auUrl : input.auUrl.slice(0, hash);
  const fragment = hash === -1 ? '' : input.auUrl.slice(hash);
  const actor = JSON.stringify({
    objectType: 'Agent',
    account: { homePage: input.actor.account.homePage, name: input.actor.account.name },
  });
  const pairs: [string, string][] = [
    ['endpoint', input.endpoint],
    ['fetch', input.fetch],
    ['actor', actor],
    ['registration', input.registration],
    ['activityId', input.activityId],
  ];
  const query = pairs.map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('&');
  let joiner = '&';
  if (!address.includes('?')) {
    joiner = '?';
  } else if (/[?&]$/.test(address)) {
    joiner = '';
  }
  return `${address}${joiner}${query}${fragment}`;
}
