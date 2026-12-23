import { SignJWT, type JWTPayload } from 'jose';
import {
  CLAIMS,
  COURSE_CONTEXT_TYPE,
  ID_TOKEN_ALGORITHM,
  LTI_VERSION,
  RESOURCE_LINK_REQUEST,
} from './vocabulary.js';

/** Only what the platform chose to share. Anything left out is not sent. */
export interface LaunchPerson {
  name?: string;
  givenName?: string;
  familyName?: string;
  email?: string;
}

export interface GradeEndpoints {
  scope: readonly string[];
  lineItems: string;
  lineItem: string;
}

export interface ResourceLinkLaunch {
  issuer: string;
  clientId: string;
  deploymentId: string;
  /** The person's id for this tool only. */
  subject: string;
  /** The tool's nonce from its authentication request, echoed once. */
  nonce: string;
  jti: string;
  targetLinkUri: string;
  resourceLink: { id: string; title?: string };
  context: { id: string; title?: string };
  /** May be empty: the claim is required, its values are not. */
  roles: readonly string[];
  person?: LaunchPerson;
  custom?: Readonly<Record<string, string>>;
  documentTarget: 'iframe' | 'window';
  returnUrl?: string;
  grades?: GradeEndpoints;
}

const DEFAULT_LIFETIME_SECONDS = 300;
// A launch is used within seconds; a long-lived token is only more time for a stolen one.
const MAX_LIFETIME_SECONDS = 600;
// LTI 1.3 Core caps these ids at 255 ASCII characters.
const MAX_ID = 255;
const REQUIRED = ['issuer', 'clientId', 'deploymentId', 'subject', 'nonce', 'jti'] as const;

function checkIds(launch: ResourceLinkLaunch): void {
  for (const name of REQUIRED) {
    if (launch[name] === '') {
      throw new Error(`lti: a launch needs ${name}`);
    }
  }
  if (launch.resourceLink.id === '' || launch.context.id === '' || launch.targetLinkUri === '') {
    throw new Error('lti: a launch needs a resource link id, a context id and a target link');
  }
  if (launch.subject.length > MAX_ID || launch.deploymentId.length > MAX_ID) {
    throw new Error(`lti: sub and deployment_id are at most ${MAX_ID} characters`);
  }
}

function checkLaunch(launch: ResourceLinkLaunch, lifetimeSeconds: number): void {
  checkIds(launch);
  if (!Number.isInteger(lifetimeSeconds) || lifetimeSeconds < 1) {
    throw new Error('lti: the token lifetime must be a whole number of seconds');
  }
  if (lifetimeSeconds > MAX_LIFETIME_SECONDS) {
    throw new Error(`lti: the token lifetime is at most ${MAX_LIFETIME_SECONDS} seconds`);
  }
}

function personClaims(person: LaunchPerson = {}): Record<string, string> {
  const named: [string, string | undefined][] = [
    ['name', person.name],
    ['given_name', person.givenName],
    ['family_name', person.familyName],
    ['email', person.email],
  ];
  return Object.fromEntries(named.filter((entry): entry is [string, string] => !!entry[1]));
}

function optionalClaims(launch: ResourceLinkLaunch): JWTPayload {
  const custom = launch.custom && Object.keys(launch.custom).length > 0 ? launch.custom : undefined;
  return {
    ...personClaims(launch.person),
    ...(custom && { [CLAIMS.custom]: { ...custom } }),
    ...(launch.grades && {
      [CLAIMS.ags]: {
        scope: [...launch.grades.scope],
        lineitems: launch.grades.lineItems,
        lineitem: launch.grades.lineItem,
      },
    }),
  };
}

/** The claims of an `LtiResourceLinkRequest` id_token (LTI 1.3 Core 5.3 and 5.4). */
export function resourceLinkClaims(
  launch: ResourceLinkLaunch,
  now: Date,
  lifetimeSeconds = DEFAULT_LIFETIME_SECONDS,
): JWTPayload {
  checkLaunch(launch, lifetimeSeconds);
  const iat = Math.floor(now.getTime() / 1000);
  return {
    iss: launch.issuer,
    aud: launch.clientId,
    azp: launch.clientId,
    sub: launch.subject,
    nonce: launch.nonce,
    jti: launch.jti,
    iat,
    exp: iat + lifetimeSeconds,
    [CLAIMS.messageType]: RESOURCE_LINK_REQUEST,
    [CLAIMS.version]: LTI_VERSION,
    [CLAIMS.deploymentId]: launch.deploymentId,
    [CLAIMS.targetLinkUri]: launch.targetLinkUri,
    [CLAIMS.resourceLink]: { ...launch.resourceLink },
    [CLAIMS.roles]: [...launch.roles],
    [CLAIMS.context]: { ...launch.context, type: [COURSE_CONTEXT_TYPE] },
    [CLAIMS.launchPresentation]: {
      document_target: launch.documentTarget,
      ...(launch.returnUrl && { return_url: launch.returnUrl }),
    },
    ...optionalClaims(launch),
  };
}

/** Signs launch claims with the platform's RSA key. Tools look the key up by `kid`. */
export async function signIdToken(
  claims: JWTPayload,
  privateKey: CryptoKey,
  kid: string,
): Promise<string> {
  if (kid === '') {
    throw new Error('lti: an id_token needs the kid of its key');
  }
  return new SignJWT(claims)
    .setProtectedHeader({ alg: ID_TOKEN_ALGORITHM, kid, typ: 'JWT' })
    .sign(privateKey);
}
