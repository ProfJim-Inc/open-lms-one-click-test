/** The LTI version every message of this library declares. */
export const LTI_VERSION = '1.3.0';
export const RESOURCE_LINK_REQUEST = 'LtiResourceLinkRequest';

const CLAIM_BASE = 'https://purl.imsglobal.org/spec/lti/claim/';

export const CLAIMS = {
  messageType: `${CLAIM_BASE}message_type`,
  version: `${CLAIM_BASE}version`,
  deploymentId: `${CLAIM_BASE}deployment_id`,
  targetLinkUri: `${CLAIM_BASE}target_link_uri`,
  resourceLink: `${CLAIM_BASE}resource_link`,
  roles: `${CLAIM_BASE}roles`,
  context: `${CLAIM_BASE}context`,
  custom: `${CLAIM_BASE}custom`,
  launchPresentation: `${CLAIM_BASE}launch_presentation`,
  toolPlatform: `${CLAIM_BASE}tool_platform`,
  ags: 'https://purl.imsglobal.org/spec/lti-ags/claim/endpoint',
} as const;

const MEMBERSHIP = 'http://purl.imsglobal.org/vocab/lis/v2/membership#';

/** The context role of a person who takes a course. */
export const LEARNER_ROLE = `${MEMBERSHIP}Learner`;
export const COURSE_CONTEXT_TYPE = 'http://purl.imsglobal.org/vocab/lis/v2/course#CourseOffering';

const AGS_SCOPE_BASE = 'https://purl.imsglobal.org/spec/lti-ags/scope/';

export const AGS_SCOPES = {
  lineItem: `${AGS_SCOPE_BASE}lineitem`,
  lineItemReadOnly: `${AGS_SCOPE_BASE}lineitem.readonly`,
  resultReadOnly: `${AGS_SCOPE_BASE}result.readonly`,
  score: `${AGS_SCOPE_BASE}score`,
} as const;

/** The scopes this platform grants. A token request may ask for more; it gets these of them. */
export const SUPPORTED_SCOPES: readonly string[] = Object.freeze([
  AGS_SCOPES.lineItemReadOnly,
  AGS_SCOPES.score,
]);

export const MEDIA_TYPES = {
  lineItem: 'application/vnd.ims.lis.v2.lineitem+json',
  lineItems: 'application/vnd.ims.lis.v2.lineitemcontainer+json',
  score: 'application/vnd.ims.lis.v1.score+json',
} as const;

export const CLIENT_ASSERTION_TYPE = 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer';

/** Asymmetric signatures only: a shared secret or `none` could be forged by anyone who sees it. */
export const ASSERTION_ALGORITHMS = Object.freeze([
  'RS256',
  'RS384',
  'RS512',
  'PS256',
  'ES256',
  'ES384',
] as const);
export const ID_TOKEN_ALGORITHM = 'RS256';
