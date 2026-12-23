import { type StoredDetails } from '../audit.js';

export const PARTY_STATUSES = [
  'invited',
  'active',
  'deactivated',
  'removed',
  'revoked',
  'deleted',
  'unknown',
] as const;
export type AuditPartyStatus = (typeof PARTY_STATUSES)[number];

export interface AuditPartyRecord {
  type: string;
  id: string;
  name: string | null;
  status: AuditPartyStatus;
}

/** Where a page ended: the last row's time, as UTC text to the microsecond, and its id. */
export interface AuditPosition {
  at: string;
  id: string;
}

/** Times are ISO 8601 text with an offset, already checked; they reach Postgres as text. */
export interface AuditFilter {
  actorType?: 'person' | 'scim_token';
  actorId?: string;
  subject?: { type: string; id: string };
  actions?: readonly string[];
  from?: string;
  to?: string;
  limit: number;
  after?: AuditPosition;
}

export interface AuditRecord {
  id: string;
  at: string;
  action: string;
  actor: AuditPartyRecord | null;
  subject: AuditPartyRecord;
  /** Where a change to a person was made: the course they were enrolled in, or the group. */
  within?: AuditPartyRecord;
  details: StoredDetails;
  requestId: string | null;
}

export interface AuditPage {
  events: AuditRecord[];
  next: AuditPosition | null;
}

export type AuditOutcome = { page: AuditPage } | { refused: 'too_broad' };
