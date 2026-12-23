import { ConsentBody, ConsentsResponse, ConsentStatus, ConsentSource } from '@open-lms/contracts';
import { recordConsent, type Database } from '@open-lms/db';
import { z } from 'zod';
import { ApiError } from '../errors.js';
import { type Log } from '../http/request-context.js';
import { type Api } from '../http/route.js';
import { CONSENT_NOTICES } from '../modules/context/consent-notices.js';
import { consentStatusesOf } from '../modules/context/consent-status.js';
import { findConsents } from '../modules/context/consent.queries.js';

const SourceParams = z.object({ source: ConsentSource });

// The history must prove which notice was seen, so only the server's current version is taken.
function currentNotice(source: ConsentSource, given: string, log: Log): string {
  const current = CONSENT_NOTICES[source];
  if (given !== current) {
    log({ level: 'info', msg: 'consent refused', source, reason: 'notice_outdated' });
    throw new ApiError(
      'notice_outdated',
      'This consent notice is out of date; show the current one',
      [{ path: 'body.noticeVersion', message: `The current notice is ${current}` }],
    );
  }
  return current;
}

// Both routes act on the caller only: a learner answers for themselves, never for someone else.
export function registerConsentRoutes(api: Api, db: () => Database): void {
  /** The caller's current answer for every source. */
  api.route({
    method: 'get',
    path: '/me/consents',
    access: 'signed-in',
    response: ConsentsResponse,
    handler: async ({ principal }) => {
      const key = { organisationId: principal.organisationId, userId: principal.id };
      return { consents: consentStatusesOf(await findConsents(db(), key)) };
    },
  });

  /** Records the caller's answer for one source; the history keeps every answer. */
  api.route({
    method: 'put',
    path: '/me/consents/:source',
    access: 'signed-in',
    params: SourceParams,
    body: ConsentBody,
    response: ConsentStatus,
    handler: async ({ principal, params, body, log }) => {
      const noticeVersion = currentNotice(params.source, body.noticeVersion, log);
      // No actorId: the learner gave this answer themselves.
      const event = await recordConsent(db(), {
        organisationId: principal.organisationId,
        userId: principal.id,
        source: params.source,
        granted: body.granted,
        noticeVersion,
      });
      log({ level: 'info', msg: 'consent recorded', source: event.source, granted: event.granted });
      return {
        source: params.source,
        granted: event.granted,
        updatedAt: event.recordedAt.toISOString(),
      };
    },
  });
}
