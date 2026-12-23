import { type Request, type RequestHandler, type Response } from 'express';
import {
  type Database,
  deleteXapiDocument,
  findXapiDocument,
  holdXapiProfile,
  listXapiDocumentIds,
  type NewXapiDocument,
  saveXapiDocument,
  type XapiDocument,
} from '@open-lms/db';
import { cmi5 } from '@open-lms/standards';
import { ApiError } from '../../errors.js';
import { readBytes } from '../../http/body.js';
import { type FilesOptions } from '../../scorm/content/files.js';
import { type ContentSettings } from '../../scorm/content/settings.js';
import { documentRecord, JSON_TYPE } from '../records.js';
import { type Caller, sentOf } from './caller.js';
import { type Asked, askedFor, type Resource } from './document-request.js';
import { checkPreconditions } from './preconditions.js';
import { notValid } from './query.js';

const ownerOf = (resource: Resource, { session }: Caller) => ({
  userId: session.userId,
  registrationId: resource === 'state' ? session.registrationId : null,
});

const isJson = (contentType: string): boolean =>
  contentType.split(';')[0].trim().toLowerCase() === JSON_TYPE;

function objectIn({ content, contentType }: NewXapiDocument): Record<string, unknown> {
  let value: unknown;
  try {
    value = isJson(contentType) ? JSON.parse(Buffer.from(content).toString('utf8')) : undefined;
  } catch {
    value = undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw notValid('body', 'Only JSON objects can be put together');
  }
  return value as Record<string, unknown>;
}

/** xAPI has POST put the fields sent over those of the document that is there. */
function merged(before: XapiDocument | undefined, sent: NewXapiDocument): NewXapiDocument {
  if (!before) {
    return sent;
  }
  const fields = { ...objectIn(before), ...objectIn(sent) };
  return documentRecord(Buffer.from(JSON.stringify(fields)), JSON_TYPE);
}

function checkPreferences({ resource, id }: Asked, document: NewXapiDocument): void {
  if (resource !== 'agentProfile' || id !== cmi5.LEARNER_PREFERENCES_PROFILE_ID) {
    return;
  }
  const checked = cmi5.checkCmi5LearnerPreferences(objectIn(document));
  if (!checked.ok) {
    throw notValid('body', checked.problems.join(' '));
  }
}

async function read(db: Database, asked: Asked, res: Response): Promise<void> {
  const owner = ownerOf(asked.resource, sentOf(res).caller);
  if (asked.id === undefined) {
    res.json(await listXapiDocumentIds(db, owner, asked.since));
    return;
  }
  const found = await findXapiDocument(db, owner, asked.id);
  if (!found) {
    throw new ApiError('not_found', 'There is no such document');
  }
  res.set({ ETag: `"${found.etag}"`, 'Last-Modified': found.updatedAt.toUTCString() });
  // Not through `set`, which adds UTF-8 to a text type: the content may have said otherwise.
  res.setHeader('Content-Type', found.contentType);
  res.end(found.content);
}

async function write(
  req: Request,
  res: Response,
  asked: Asked & { id: string },
  { maxStateBytes }: ContentSettings,
): Promise<void> {
  const { resource, id } = asked;
  const type = req.get('content-type') ?? 'application/octet-stream';
  const sent =
    req.method === 'DELETE' ? undefined : documentRecord(await readBytes(req, res), type);
  await sentOf(res).change(async (caller, tx) => {
    const owner = ownerOf(resource, caller);
    if (resource === 'agentProfile') {
      await holdXapiProfile(tx, owner.userId);
    }
    const before = await findXapiDocument(tx, owner, id);
    checkPreconditions(req, before?.etag, resource === 'agentProfile');
    if (!sent) {
      await deleteXapiDocument(tx, owner, id);
      return { answer: undefined };
    }
    const document = req.method === 'POST' ? merged(before, sent) : sent;
    checkPreferences(asked, document);
    if ((await saveXapiDocument(tx, owner, id, document, maxStateBytes)) === 'full') {
      throw new ApiError('payload_too_large', 'The content keeps more documents than allowed');
    }
    return { answer: undefined };
  });
  res.status(204).end();
}

/** The State API or the Agent Profile API, for the launch's own learner, AU and registration. */
export function documents(
  { db, settings }: Pick<FilesOptions, 'db' | 'settings'>,
  resource: Resource,
): RequestHandler {
  return async (req, res) => {
    const asked = askedFor(req, resource, sentOf(res).caller);
    if (req.method === 'GET' || req.method === 'HEAD') {
      await read(db, asked, res);
      return;
    }
    const { id } = asked;
    if (id === undefined) {
      throw notValid(resource === 'state' ? 'stateId' : 'profileId', 'It is needed');
    }
    await write(req, res, { ...asked, id }, settings);
  };
}
