import { type ConsentListItem } from '@open-lms/contracts';
import { CONSENT_NOTICES, CONSENT_SOURCES } from './consent-notices.js';
import { type ConsentRow } from './consent.queries.js';

const answerOf = (row: ConsentRow | undefined) =>
  row ? { granted: row.granted, updatedAt: row.updatedAt.toISOString() } : { granted: false };

/** Every consent source in order; one never answered is no, with no date. */
export function consentStatusesOf(rows: readonly ConsentRow[]): ConsentListItem[] {
  const bySource = new Map(rows.map((row) => [row.source, row]));
  return CONSENT_SOURCES.map((source) => ({
    source,
    ...answerOf(bySource.get(source)),
    noticeVersion: CONSENT_NOTICES[source],
  }));
}
