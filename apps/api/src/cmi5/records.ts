import { createHash } from 'node:crypto';
import { type NewXapiDocument, type NewXapiStatement } from '@open-lms/db';
import { type cmi5, type xapi } from '@open-lms/standards';

export const JSON_TYPE = 'application/json';
export const XAPI_VERSION = '1.0.3';

/** The learner as content sees them: an id the LMS knows, and no name or email address. */
export const actorOf = (webOrigin: string, userId: string): cmi5.Cmi5Actor => ({
  objectType: 'Agent',
  account: { homePage: webOrigin, name: userId },
});

/** A statement as it is kept, with what xAPI has the LMS add: when, by whom, which version. */
export function statementRecord(
  statement: xapi.Statement,
  { now, webOrigin }: { now: number; webOrigin: string },
): NewXapiStatement {
  if (statement.id === undefined) {
    throw new Error('a statement without an id cannot be kept');
  }
  const id = statement.id.toLowerCase();
  const storedAt = new Date(now);
  return {
    id,
    storedAt,
    statement: {
      ...statement,
      id,
      stored: storedAt.toISOString(),
      authority: { objectType: 'Agent', account: { homePage: webOrigin, name: 'open-lms' } },
      version: statement.version ?? '1.0.0',
    },
  };
}

/** A document as it is kept. xAPI says how its tag is made: it only tells versions apart. */
export const documentRecord = (content: Uint8Array, contentType: string): NewXapiDocument => ({
  content,
  contentType,
  etag: createHash('sha1').update(content).digest('hex'),
});
