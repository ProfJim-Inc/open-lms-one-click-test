import { sql } from 'drizzle-orm';
import { storedDetails } from '../audit.js';
import { type Database } from '../sign-in.js';
import { nameParties } from './parties.js';
import { pageRows } from './query.js';
import { type AuditFilter, type AuditOutcome, type AuditPage } from './types.js';
import { partiesIn, withinOf } from './within.js';

export * from './types.js';

/** How long each statement of a page may take before the search is refused as too broad. */
export const AUDIT_SEARCH_TIMEOUT_MS = 3000;

const CANCELLED = '57014';

interface DriverError {
  code?: unknown;
  cause?: DriverError;
}
// Drizzle wraps the driver's error, so the SQLSTATE may sit on the error or on its cause.
const sqlStateOf = (err: unknown): unknown =>
  (err as DriverError | undefined)?.code ?? (err as DriverError | undefined)?.cause?.code;

async function readPage(
  db: Database,
  organisationId: string,
  filter: AuditFilter,
  timeoutMs: number,
): Promise<AuditPage> {
  return db.transaction(
    async (tx) => {
      await tx.execute(sql`select set_config('statement_timeout', ${String(timeoutMs)}, true)`);
      const rows = await pageRows(tx, organisationId, filter);
      const shown = rows.slice(0, filter.limit).map((row) => {
        const details = storedDetails(row.action, row.details);
        return { ...row, details, within: withinOf(details) };
      });
      const parties = shown.flatMap((row) => partiesIn(row, row.within));
      const partyOf = await nameParties(tx, organisationId, parties);
      const events = shown.map(({ within, ...row }) => ({
        id: row.id,
        at: row.at,
        action: row.action,
        actor: row.actorId === null ? null : partyOf(row.actorType, row.actorId),
        subject:
          row.action === 'organisation.setup_completed'
            ? { ...partyOf(row.targetType, row.targetId), name: null }
            : partyOf(row.targetType, row.targetId),
        ...(within && { within: partyOf(within.type, within.id) }),
        details: row.details,
        requestId: row.requestId,
      }));
      const last = shown.at(-1);
      const next = rows.length > filter.limit && last ? { at: last.at, id: last.id } : null;
      return { events, next };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

/**
 * One page of an organisation's audit log, newest first. Refused when it takes longer than the
 * timeout: two filters can each match millions of rows and together only a few.
 */
export async function listAuditEvents(
  db: Database,
  organisationId: string,
  filter: AuditFilter,
  options: { timeoutMs?: number } = {},
): Promise<AuditOutcome> {
  try {
    const page = await readPage(
      db,
      organisationId,
      filter,
      options.timeoutMs ?? AUDIT_SEARCH_TIMEOUT_MS,
    );
    return { page };
  } catch (err) {
    if (sqlStateOf(err) === CANCELLED) {
      return { refused: 'too_broad' };
    }
    throw err;
  }
}
