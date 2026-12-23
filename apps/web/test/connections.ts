import type { ConnectorState } from '@open-lms/contracts';

/** A person's Google Drive, not connected yet, unless told otherwise. */
export const connection = (over: Partial<ConnectorState> = {}): ConnectorState => ({
  provider: 'google_drive',
  name: 'Google Drive',
  status: 'not_connected',
  problem: null,
  connectedAt: null,
  lastSyncedAt: null,
  records: 0,
  ...over,
});

const READ = '2026-12-01T09:00:00.000Z';

export const connected = (over: Partial<ConnectorState> = {}): ConnectorState =>
  connection({ status: 'connected', connectedAt: READ, lastSyncedAt: READ, records: 42, ...over });
