import { type RequestHandler, type Response } from 'express';
import { type Database, findXapiStatements } from '@open-lms/db';
import { xapi } from '@open-lms/standards';
import { ApiError } from '../../errors.js';
import { readBody } from '../../http/body.js';
import { type Log } from '../../http/request-context.js';
import { type ContentSettings } from '../../scorm/content/settings.js';
import { sentOf } from './caller.js';
import { neededParameter, notValid, parameter } from './query.js';
import { changesOf, readStatements, StatementsRefused } from './statement-store.js';
import { CONSISTENT } from './xapi-headers.js';

const STATEMENT_ID = 'statementId';

interface StoreOptions {
  log: Log;
  settings: ContentSettings;
}

/** Stores statements, all or none. A refusal is logged by rule: it is how a course gets stuck. */
async function store(
  res: Response,
  { log, settings }: StoreOptions,
  statements: xapi.Statement[],
): Promise<void> {
  const { caller, change } = sentOf(res);
  try {
    await change(async (current, tx) => ({
      answer: undefined,
      changes: await changesOf(tx, current, statements, settings.maxStateBytes),
    }));
  } catch (err) {
    if (err instanceof StatementsRefused) {
      const { attemptId } = caller.session;
      const rules = [...new Set(err.problems.map(({ code }) => code))];
      log({ level: 'warn', msg: 'cmi5 statements refused', attemptId, rules });
    }
    throw err;
  }
}

function statementId(value: string): string {
  if (!xapi.isUuid(value)) {
    throw notValid(STATEMENT_ID, 'It must be a UUID');
  }
  return value.toLowerCase();
}

/** Statements from the content, one or many. Answers with their ids. */
export const postStatements =
  (options: StoreOptions): RequestHandler =>
  async (req, res) => {
    const statements = readStatements(await readBody(req, res));
    await store(res, options, statements);
    res.json(statements.map(({ id }) => id));
  };

/** One statement from the content, with its id in the address. */
export const putStatement =
  (options: StoreOptions): RequestHandler =>
  async (req, res) => {
    const id = statementId(neededParameter(req, STATEMENT_ID));
    const body = await readBody(req, res);
    if (Array.isArray(body)) {
      throw notValid('body', 'It must be one statement');
    }
    const [statement] = readStatements({ id, ...(body as object) });
    if (statement.id?.toLowerCase() !== id) {
      throw notValid(STATEMENT_ID, 'It is not the id of the statement');
    }
    await store(res, options, [statement]);
    res.status(204).end();
  };

/** One statement of the launch's own registration, by its id. */
export const getStatement =
  (db: Database): RequestHandler =>
  async (req, res) => {
    const { session, now } = sentOf(res).caller;
    if (parameter(req, STATEMENT_ID) === undefined) {
      throw notValid(STATEMENT_ID, 'Statements can be read one at a time, by id');
    }
    const id = statementId(neededParameter(req, STATEMENT_ID));
    const [found] = await findXapiStatements(db, session.organisationId, [id]);
    if (found?.registrationId !== session.registrationId) {
      throw new ApiError('not_found', 'There is no such statement');
    }
    res.set(CONSISTENT, new Date(now).toISOString()).json(found.statement);
  };
