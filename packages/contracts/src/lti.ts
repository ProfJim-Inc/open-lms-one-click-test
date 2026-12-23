import { z } from 'zod';
import { ContentUrl } from './courses/content.js';

const Timestamp = z.iso.datetime();

/** What an LTI tool may be told about the person, each only when an admin allows it. */
export const LTI_FIELDS = ['name', 'email', 'roles'] as const;
export const LtiField = z.enum(LTI_FIELDS);
export type LtiField = z.infer<typeof LtiField>;

const MAX_REDIRECT_URIS = 10;
const MAX_CUSTOM = 50;
// A PEM or JWK public key is well under this; a pasted certificate chain would not be.
const MAX_PASTED_KEY = 16_384;

const unique = <T>(values: T[]) => new Set(values).size === values.length;

/** How the tool proves itself to the token endpoint: its key set address, or a pasted key. */
export const LtiToolKeyInput = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('jwks_url'), url: ContentUrl }),
  z.strictObject({ kind: z.literal('public_key'), key: z.string().min(1).max(MAX_PASTED_KEY) }),
]);

const Custom = z
  .record(z.string().regex(/^[a-z0-9_]{1,64}$/, 'Use a-z, 0-9 and _'), z.string().max(1024))
  .refine((custom) => Object.keys(custom).length <= MAX_CUSTOM, `At most ${MAX_CUSTOM}`);

const toolFields = {
  name: z.string().trim().min(1).max(200),
  /** The tool's OIDC login initiation address. */
  loginUrl: ContentUrl,
  /** Where the tool takes the launch; each is matched exactly. */
  redirectUris: z.array(ContentUrl).min(1).max(MAX_REDIRECT_URIS).refine(unique, 'Each once'),
  /** Where a course of this tool starts unless the course says otherwise. */
  targetLinkUri: ContentUrl,
  key: LtiToolKeyInput,
  /** Sent to the tool with every launch, as LTI custom parameters. */
  custom: Custom,
  allowedFields: z.array(LtiField).refine(unique, 'Each once'),
};

export const LtiToolInput = z.strictObject({
  ...toolFields,
  custom: toolFields.custom.default({}),
  allowedFields: toolFields.allowedFields.default([]),
});
export type LtiToolInput = z.infer<typeof LtiToolInput>;

export const LtiToolChange = z
  .strictObject(toolFields)
  .partial()
  .refine((change) => Object.keys(change).length > 0, 'Change at least one field');
export type LtiToolChange = z.infer<typeof LtiToolChange>;

export const LtiToolParams = z.object({ toolId: z.guid() });

/** What the admin enters at the tool so it knows this LMS. */
export const LtiPlatformDetails = z.object({
  issuer: z.string(),
  clientId: z.guid(),
  deploymentId: z.guid(),
  authenticationUrl: z.string(),
  tokenUrl: z.string(),
  jwksUrl: z.string(),
});

export const LtiTool = z.object({
  id: z.guid(),
  name: z.string(),
  loginUrl: z.string(),
  redirectUris: z.array(z.string()),
  targetLinkUri: z.string(),
  key: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('jwks_url'), url: z.string() }),
    z.object({ kind: z.literal('public_key'), key: z.record(z.string(), z.string()) }),
  ]),
  custom: z.record(z.string(), z.string()),
  allowedFields: z.array(LtiField),
  platform: LtiPlatformDetails,
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type LtiTool = z.infer<typeof LtiTool>;

export const LtiToolList = z.object({
  items: z.array(LtiTool),
  /**
   * Whether this install sends anything about a person to a tool at all. Where it does not, a
   * tool's `allowedFields` change nothing.
   */
  sharesPersonData: z.boolean(),
});
export type LtiToolList = z.infer<typeof LtiToolList>;

/**
 * What calling a saved tool's addresses showed. `answers`: also when it was with an error, as many
 * tools do without a learner. `not_allowed`: the address leads to the LMS server itself.
 */
export const LtiToolCheck = z.object({
  login: z.enum(['answers', 'not_found', 'unreachable', 'not_allowed']),
  key: z.enum(['usable', 'pasted', 'no_usable_key', 'unreachable', 'not_allowed']),
});
export type LtiToolCheck = z.infer<typeof LtiToolCheck>;

/** A tool as a course author picks it: only its name. */
export const LtiToolChoices = z.object({
  items: z.array(z.object({ id: z.guid(), name: z.string() })),
});
export type LtiToolChoices = z.infer<typeof LtiToolChoices>;

export const LtiPlatformKey = z.object({
  kid: z.guid(),
  createdAt: Timestamp,
  signsFrom: Timestamp,
  signsUntil: Timestamp.nullable(),
  publishedUntil: Timestamp.nullable(),
});
export type LtiPlatformKey = z.infer<typeof LtiPlatformKey>;

export const LtiPlatformKeyList = z.object({ items: z.array(LtiPlatformKey) });
