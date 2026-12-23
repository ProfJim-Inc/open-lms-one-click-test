import { type ConnectorState } from '@open-lms/contracts';
import { type ConnectorConnection } from '@open-lms/db';

// Tried again by itself: connecting again would not help.
const ON_ITS_OWN: ReadonlySet<string> = new Set(['unavailable', 'app_refused']);

function statusOf({ problem, lastSyncedAt }: ConnectorConnection): ConnectorState['status'] {
  if (problem) {
    return ON_ITS_OWN.has(problem) ? 'failed' : 'needs_reconnecting';
  }
  return lastSyncedAt ? 'connected' : 'syncing';
}

/** One provider as people see it, with its connection when there is one. */
export function stateOf(
  { id, name }: { id: string; name: string },
  connection: ConnectorConnection | undefined,
): ConnectorState {
  if (!connection) {
    const none = { problem: null, connectedAt: null, lastSyncedAt: null, records: 0 };
    return { provider: id, name, status: 'not_connected', ...none };
  }
  return {
    provider: id,
    name,
    status: statusOf(connection),
    problem: connection.problem,
    connectedAt: connection.connectedAt.toISOString(),
    lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
    records: connection.records,
  };
}
