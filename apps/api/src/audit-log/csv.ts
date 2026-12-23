import { type AuditPartyRecord, type AuditRecord } from '@open-lms/db';
import { toCsv, type CsvRow } from '../http/csv.js';

const HEADER = [
  'Time (UTC)',
  'Who',
  'Who type',
  'Who id',
  'Action',
  'What',
  'What type',
  'What id',
  'Details',
  'Request id',
  'Course or group',
];
/** No one signed in made the change: the install did, as the first setup does. */
const SYSTEM = 'system';

const partyCells = (party: AuditPartyRecord | null): CsvRow =>
  party === null ? [null, SYSTEM, null] : [party.name, party.type, party.id];

const detailsText = (details: AuditRecord['details']): string =>
  Object.entries(details)
    .map(([key, value]) => `${key}: ${[value].flat().join(', ')}`)
    .join('; ');

const rowOf = (event: AuditRecord): CsvRow => [
  event.at,
  ...partyCells(event.actor),
  event.action,
  ...partyCells(event.subject),
  detailsText(event.details),
  event.requestId,
  event.within?.name ?? null,
];

/** The records as a CSV file, with the action and detail names as they are stored. */
export const auditCsv = (events: readonly AuditRecord[]): string =>
  toCsv(HEADER, events.map(rowOf));
