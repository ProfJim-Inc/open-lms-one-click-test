import { and, count, eq, inArray, sql } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';

const { xapiStatements } = schema;

export interface NewXapiStatement {
  id: string;
  statement: unknown;
  storedAt: Date;
}

export interface StoredXapiStatement {
  /** In lower case, as the database writes it. */
  id: string;
  registrationId: string;
  statement: unknown;
}

/** Statements by id, whichever registration of the organisation has them: an id is used once. */
export async function findXapiStatements(
  db: Database,
  organisationId: string,
  ids: readonly string[],
): Promise<StoredXapiStatement[]> {
  if (ids.length === 0) {
    return [];
  }
  const { id, registrationId, statement } = xapiStatements;
  return db
    .select({ id, registrationId, statement })
    .from(xapiStatements)
    .where(and(eq(xapiStatements.organisationId, organisationId), inArray(id, [...ids])));
}

/** Most statements of a registration, but for the few that cmi5 itself needs. */
export const MAX_XAPI_STATEMENTS = 10_000;

// As much as the database takes for one, or more when it compresses it.
const LENGTH_BYTES = 4;
const bytesOf = ({ statement }: NewXapiStatement): number =>
  Buffer.byteLength(JSON.stringify(statement)) + LENGTH_BYTES;

/** Whether a registration may keep these too, by number and with `maxBytes` for all it has. */
export async function hasRoomForXapiStatements(
  tx: Transaction,
  registrationId: string,
  added: readonly NewXapiStatement[],
  maxBytes: number,
): Promise<boolean> {
  if (added.length === 0) {
    return true;
  }
  const [kept] = await tx
    .select({
      number: count(),
      bytes: sql<number>`coalesce(sum(pg_column_size(${xapiStatements.statement})), 0)::float8`,
    })
    .from(xapiStatements)
    .where(eq(xapiStatements.registrationId, registrationId));
  const bytes = added.reduce((total, one) => total + bytesOf(one), kept.bytes);
  return kept.number + added.length <= MAX_XAPI_STATEMENTS && bytes <= maxBytes;
}

const PER_INSERT = 500;

export async function addXapiStatements(
  tx: Transaction,
  owner: { organisationId: string; registrationId: string },
  statements: readonly NewXapiStatement[],
): Promise<void> {
  const { organisationId, registrationId } = owner;
  for (let at = 0; at < statements.length; at += PER_INSERT) {
    const batch = statements.slice(at, at + PER_INSERT);
    await tx
      .insert(xapiStatements)
      .values(batch.map((one) => ({ ...one, organisationId, registrationId })));
  }
}
