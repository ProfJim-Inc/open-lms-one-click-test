import { ConnectorError, type RecordConnector, type SourceRecord } from '@open-lms/connectors';
import {
  claimDueConnection,
  failSync,
  personPrincipal,
  removeEndedConnections,
  resealKey,
  saveSync,
  SYNC_LEASE_MINUTES,
  type ConnectorProblem,
  type Database,
  type DueConnection,
  type NewConnectorRecord,
} from '@open-lms/db';
import { reasonOf } from '../../errors.js';
import { type Log } from '../../http/request-context.js';
import { forgetToken, openOwn } from './personal.js';
import { type Connectors } from './settings.js';

const LOOK_EVERY_MS = 60_000;
// Ends well before the lease does, so two servers never read for the same connection.
const SYNC_MS = (SYNC_LEASE_MINUTES - 10) * 60_000;
// These can pass without anyone connecting again. While the install key is being changed, a server
// that does not have the new one yet cannot open what another server sealed.
const RETRIED: ReadonlySet<ConnectorProblem> = new Set([
  'unavailable',
  'app_refused',
  'key_unreadable',
]);
// More than a real company has per connection; it keeps one bad read from using up the memory.
const MAX_RECORDS = 200_000;

// What comes from someone's own account is for them alone, whatever the connector says.
const toRow = (
  { id, kind, title, url, allowedPrincipals }: SourceRecord,
  userId: string | null,
): NewConnectorRecord => ({
  externalId: id,
  kind,
  title,
  url: url ?? null,
  allowedPrincipals: userId === null ? allowedPrincipals : [personPrincipal(userId)],
});

// Read to the end before anything is saved: half a list would look like the rest was deleted.
async function readAll(
  connector: RecordConnector,
  userId: string | null,
): Promise<NewConnectorRecord[]> {
  const signal = AbortSignal.timeout(SYNC_MS);
  const rows: NewConnectorRecord[] = [];
  for await (const record of connector.records(signal)) {
    if (rows.length === MAX_RECORDS || signal.aborted) {
      throw new ConnectorError('unavailable');
    }
    rows.push(toRow(record, userId));
  }
  return rows;
}

async function openConnector(
  db: Database,
  connectors: Connectors,
  due: DueConnection,
): Promise<RecordConnector | ConnectorProblem> {
  const { box } = connectors;
  const key = box.open(due, due);
  if (key === undefined) {
    return 'key_unreadable';
  }
  if (box.isOld(due)) {
    await resealKey(db, due, box.seal(key, due));
  }
  const renewed = (next: string) => resealKey(db, due, box.seal(next, due));
  return openOwn(db, connectors, due, { token: key, renewed });
}

async function syncOne(db: Database, connectors: Connectors, due: DueConnection, log: Log) {
  const about = { connectionId: due.id, provider: due.provider };
  const fail = async (problem: ConnectorProblem) => {
    await failSync(db, due, problem, RETRIED.has(problem));
    log({ level: 'warn', msg: 'connector sync failed', ...about, problem });
  };
  const connector = await openConnector(db, connectors, due);
  if (typeof connector === 'string') {
    return fail(connector);
  }
  try {
    const rows = await readAll(connector, due.userId);
    const saved = await saveSync(db, due, rows);
    const msg = saved ? 'connector synced' : 'connector sync dropped: the connection changed';
    log({ level: 'info', msg, ...about, records: rows.length });
  } catch (err) {
    if (!(err instanceof ConnectorError)) {
      log({ level: 'error', msg: 'connector broke', ...about, reason: reasonOf(err) });
    }
    await fail(err instanceof ConnectorError ? err.reason : 'unavailable');
  }
}

// Someone who was deactivated cannot sign in to disconnect, so it is done for them.
async function forgetEnded(db: Database, connectors: Connectors, log: Log): Promise<void> {
  for (const ended of await removeEndedConnections(db)) {
    const token = connectors.box.open(ended, ended);
    const revoked = await forgetToken(db, connectors, ended, token);
    const { provider } = ended;
    log({ level: 'info', msg: 'connector of a deactivated person removed', provider, revoked });
  }
}

/** Removes what is no longer wanted, then syncs every connection that is due, one by one. */
export async function syncDue(db: Database, connectors: Connectors, log: Log): Promise<void> {
  await forgetEnded(db, connectors, log);
  for (
    let due = await claimDueConnection(db);
    due !== undefined;
    due = await claimDueConnection(db)
  ) {
    await syncOne(db, connectors, due, log);
  }
}

/** Looks for due connections every minute. Any number of servers may run it at once. */
export function startConnectorSync(
  db: Database,
  connectors: Connectors,
  log: Log,
  everyMs = LOOK_EVERY_MS,
): () => void {
  let running = false;
  const look = async () => {
    if (running) {
      return;
    }
    running = true;
    try {
      await syncDue(db, connectors, log);
    } catch (err) {
      log({ level: 'error', msg: 'connector sync could not run', reason: reasonOf(err) });
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void look(), everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
