import { ConsentSource } from '@open-lms/contracts';

/** The sources the consent routes accept and list, in the order `GET /me/consents` lists them. */
export const CONSENT_SOURCES: readonly ConsentSource[] = ConsentSource.options;

/**
 * The current consent notice version for each source. An answer is only recorded against the
 * current one, so `consent_events` proves which notice text the learner saw. Bump a source's
 * version here when its notice text changes; admins cannot edit these yet.
 */
export const CONSENT_NOTICES: Readonly<Record<(typeof CONSENT_SOURCES)[number], string>> = {
  crm: 'v1',
  docs: 'v1',
  tickets: 'v1',
};
