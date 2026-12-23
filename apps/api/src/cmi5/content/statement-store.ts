import { isDeepStrictEqual } from 'node:util';
import {
  type Cmi5Changes,
  findXapiStatements,
  hasRoomForXapiStatements,
  type NewXapiStatement,
  type Transaction,
} from '@open-lms/db';
import { cmi5, xapi } from '@open-lms/standards';
import { ApiError } from '../../errors.js';
import { resultOf } from '../outcome.js';
import { statementRecord } from '../records.js';
import { type Caller, GRACE_SECONDS } from './caller.js';

const CODES = { 400: 'validation_failed', 403: 'forbidden', 413: 'payload_too_large' } as const;

/** Statements that are not taken, by the names of the rules they break. */
export class StatementsRefused extends ApiError {
  constructor(
    status: keyof typeof CODES,
    readonly problems: readonly { code: string; path: string; message: string }[],
  ) {
    super(
      CODES[status],
      'The statements are not accepted',
      problems.map(({ path, code, message }) => ({ path, message: `${code}: ${message}` })),
    );
  }
}

const at = (index: number): string => `statements[${index}]`;

/** Checks statements as xAPI, before anything of the launch is held for them. */
export function readStatements(body: unknown): xapi.Statement[] {
  const checked = xapi.validateXapiStatements(body);
  if (!checked.ok) {
    throw new StatementsRefused(400, checked.problems);
  }
  const { statements, signed } = checked;
  const index = statements.findIndex(
    ({ attachments = [] }, place) =>
      signed[place] || attachments.some(({ fileUrl }) => fileUrl === undefined),
  );
  if (index !== -1) {
    const message = 'Signatures and attached files are not supported';
    throw new StatementsRefused(400, [{ code: 'attachment', path: at(index), message }]);
  }
  return statements;
}

// The id is compared before this is, without regard to case.
const SET_BY_LMS = new Set(['id', 'stored', 'authority', 'version']);

/** What the content itself said, as JSON gives it back. */
const saidIn = (statement: unknown): unknown =>
  Object.entries(JSON.parse(JSON.stringify(statement)) as object)
    .filter(([name]) => !SET_BY_LMS.has(name))
    .sort(([a], [b]) => (a < b ? -1 : 1));

/**
 * Leaves out what is already kept: content that got no answer sends again, and cmi5 has no rule
 * for that. The same id with something else in it is a conflict.
 */
async function withoutKept(tx: Transaction, caller: Caller, statements: xapi.Statement[]) {
  const { organisationId, registrationId } = caller.session;
  const ids = statements.flatMap(({ id }) => (id === undefined ? [] : [id.toLowerCase()]));
  const kept = new Map(
    (await findXapiStatements(tx, organisationId, ids)).map((one) => [one.id, one]),
  );
  return statements.flatMap((statement, index) => {
    const before = kept.get(statement.id?.toLowerCase() ?? '');
    if (!before) {
      return [{ statement, index }];
    }
    const same =
      before.registrationId === registrationId &&
      isDeepStrictEqual(saidIn(before.statement), saidIn(statement));
    if (!same) {
      throw new ApiError('conflict', 'A statement with this id is already kept', [
        { path: at(index), message: 'Its content is not the same' },
      ]);
    }
    return [];
  });
}

interface Fresh {
  index: number;
  kind: cmi5.Cmi5StatementKind;
  record: NewXapiStatement;
}

/**
 * Stops content that never stops sending. What cmi5 itself defines always has room, as a session
 * has each of those once: a learner can still finish. Sent with others that have none, it is
 * refused with them, so that nothing is left out unsaid, and can be sent again without them.
 */
async function checkRoom(
  tx: Transaction,
  { session }: Caller,
  fresh: readonly Fresh[],
  maxBytes: number,
): Promise<void> {
  const limited = fresh.filter(({ kind }) => kind !== 'defined');
  const records = limited.map(({ record }) => record);
  if (!(await hasRoomForXapiStatements(tx, session.registrationId, records, maxBytes))) {
    const message =
      'This attempt has no room for more of these. Send cmi5 defined statements without them';
    throw new StatementsRefused(413, [
      { code: 'too-many-kept', path: at(limited[0].index), message },
    ]);
  }
}

/** Runs new statements through the cmi5 rules. Gives what to store, or nothing when none is new. */
export async function changesOf(
  tx: Transaction,
  caller: Caller,
  statements: xapi.Statement[],
  maxBytes: number,
): Promise<Cmi5Changes> {
  const fresh = await withoutKept(tx, caller, statements);
  if (fresh.length === 0) {
    return {};
  }
  const { registration, course, now } = caller;
  const given = fresh.map(({ statement }) => statement);
  const checked = cmi5.checkCmi5Statements(registration, course, given, {
    now,
    graceSeconds: GRACE_SECONDS,
  });
  if (!checked.ok) {
    throw new StatementsRefused(
      checked.status,
      checked.problems.map(({ index, ...rest }) => ({ ...rest, path: at(fresh[index].index) })),
    );
  }
  const webOrigin = registration.actor.account.homePage;
  const recordOf = (one: xapi.Statement) => statementRecord(one, { now, webOrigin });
  const records = fresh.map(({ statement, index }, place) => ({
    index,
    kind: checked.kinds[place],
    record: recordOf(statement),
  }));
  await checkRoom(tx, caller, records, maxBytes);
  return {
    record: checked.registration,
    statements: [...records.map(({ record }) => record), ...checked.statements.map(recordOf)],
    result: resultOf(checked.registration),
  };
}
