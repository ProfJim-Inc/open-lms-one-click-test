import { type AuthenticatedLaunch } from '@open-lms/db';
import { lti } from '@open-lms/standards';
import { type InstallMode } from '../modules/context/build-context-packet.js';

/**
 * What the tool learns about the person. By default only an id it alone knows them by. Name,
 * email and role go only to a tool the admin allowed each for, and only from an install that is
 * `connected` (the context policy's mode): an internal-only install sends nothing about people
 * out, whatever a tool's settings say.
 */
export function personFor(launch: AuthenticatedLaunch, mode: InstallMode): lti.LaunchPerson {
  if (mode !== 'connected') {
    return {};
  }
  const allowed = new Set(launch.allowedFields);
  const person: lti.LaunchPerson = {};
  if (allowed.has('name')) {
    const name =
      launch.displayName ?? [launch.givenName, launch.familyName].filter(Boolean).join(' ');
    Object.assign(
      person,
      name && { name },
      launch.givenName && { givenName: launch.givenName },
      launch.familyName && { familyName: launch.familyName },
    );
  }
  if (allowed.has('email')) {
    person.email = launch.email;
  }
  return person;
}

export const rolesFor = (launch: AuthenticatedLaunch, mode: InstallMode): string[] =>
  mode === 'connected' && launch.allowedFields.includes('roles') ? [lti.LEARNER_ROLE] : [];

export interface LaunchAddresses {
  issuer: string;
  lineItems: string;
  lineItem: string;
}

/** The launch as the id_token states it. The course is both the context and the resource link. */
export function launchFor(
  launch: AuthenticatedLaunch,
  nonce: string,
  addresses: LaunchAddresses,
  mode: InstallMode,
): lti.ResourceLinkLaunch {
  const course = { id: launch.courseId, title: launch.courseTitle };
  return {
    issuer: addresses.issuer,
    clientId: launch.clientId,
    deploymentId: launch.deploymentId,
    subject: launch.subject,
    nonce,
    jti: crypto.randomUUID(),
    targetLinkUri: launch.targetLinkUri,
    resourceLink: course,
    context: course,
    roles: rolesFor(launch, mode),
    person: personFor(launch, mode),
    custom: launch.custom,
    documentTarget: 'iframe',
    grades: {
      scope: lti.SUPPORTED_SCOPES,
      lineItems: addresses.lineItems,
      lineItem: addresses.lineItem,
    },
  };
}
