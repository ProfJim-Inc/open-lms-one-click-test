import { z } from 'zod';

/** The changes to connectors that the audit log records. */
export const CONNECTOR_ACTIONS = [
  'connector.connected',
  'connector.disconnected',
  'connector.own_connected',
  'connector.own_disconnected',
  'connector_app.saved',
  'connector_app.removed',
] as const;

/**
 * What people call each provider. The audit log names one long after its connection is gone, so
 * the name of a provider that is taken out stays here.
 */
export const CONNECTOR_NAMES: Readonly<Record<string, string>> = {
  github: 'GitHub',
  google_calendar: 'Google Calendar',
  google_drive: 'Google Drive',
  hubspot: 'HubSpot',
  jira: 'Jira',
  linear: 'Linear',
  notion: 'Notion',
  onedrive: 'OneDrive',
  outlook_calendar: 'Outlook Calendar',
  salesforce: 'Salesforce',
};

const oneWord = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[\x21-\x7e]+$/, { message: 'Paste this on its own, with no spaces in it' });

/** The app an admin registered at a provider, so that people can sign in there themselves. */
export const ConnectorAppBody = z.strictObject({
  clientId: oneWord(500),
  clientSecret: oneWord(1000),
});
export type ConnectorAppBody = z.infer<typeof ConnectorAppBody>;

/**
 * What the admin saw before the change: the app's `savedAt`, or `none` when there was no app. The
 * change is refused when that is no longer so. Left out, nothing is compared.
 */
export const ConnectorAppSeen = z.strictObject({
  savedAt: z.union([z.literal('none'), z.iso.datetime()]).optional(),
});
export type ConnectorAppSeen = z.infer<typeof ConnectorAppSeen>;

/** A provider people can sign in to once its app is saved. Never holds the secret. */
export const ConnectorAppState = z.object({
  provider: z.string(),
  name: z.string(),
  /** What the admin enters at the provider as the redirect address. */
  returnUrl: z.string(),
  /** Null until an app is saved. */
  clientId: z.string().nullable(),
  savedAt: z.iso.datetime().nullable(),
  /** How many people connected their account. */
  people: z.number().int(),
  /** When anyone's account was last read; null when none was yet. */
  lastSyncedAt: z.iso.datetime().nullable(),
});
export type ConnectorAppState = z.infer<typeof ConnectorAppState>;

export const ConnectorAppList = z.object({ items: z.array(ConnectorAppState) });
export type ConnectorAppList = z.infer<typeof ConnectorAppList>;

/** Where to send the browser so that the person can sign in. */
export const ConnectorSignIn = z.object({ url: z.url() });
export type ConnectorSignIn = z.infer<typeof ConnectorSignIn>;

/** What the provider added to the return address. */
export const FinishSignInBody = z.strictObject({
  state: z.string().min(1).max(200),
  code: z.string().min(1).max(4000),
});
export type FinishSignInBody = z.infer<typeof FinishSignInBody>;

export const FinishedSignIn = z.object({ provider: z.string(), name: z.string() });
export type FinishedSignIn = z.infer<typeof FinishedSignIn>;

export const CONNECTOR_STATUSES = [
  'not_connected',
  /** Connected; the first read has not finished yet. */
  'syncing',
  'connected',
  /** The last read failed. It is tried again by itself. */
  'failed',
  /** The key is refused or lacks a permission, so whoever connected has to connect again. Or it
   * cannot be opened, which passes by itself when the install key is right again. */
  'needs_reconnecting',
] as const;

/** One provider and how its connection is doing. Never holds the key, or any part of it. */
export const ConnectorState = z.object({
  provider: z.string(),
  name: z.string(),
  status: z.enum(CONNECTOR_STATUSES),
  /** Why the last read failed; null when it did not. */
  problem: z
    .enum(['key_refused', 'missing_access', 'key_unreadable', 'app_refused', 'unavailable'])
    .nullable(),
  connectedAt: z.iso.datetime().nullable(),
  lastSyncedAt: z.iso.datetime().nullable(),
  /** How many titles and links are held. */
  records: z.number().int(),
});
export type ConnectorState = z.infer<typeof ConnectorState>;

export const ConnectorList = z.object({ items: z.array(ConnectorState) });
export type ConnectorList = z.infer<typeof ConnectorList>;
