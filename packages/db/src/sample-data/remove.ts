import { and, count, eq, is, notLike, or, sql, type SQL } from 'drizzle-orm';
import { getTableConfig, PgTable, type PgColumn } from 'drizzle-orm/pg-core';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { SAMPLE_ID_PREFIX, SAMPLE_ORGANISATION_ID } from './ids.js';
import { SampleDataError } from './reason.js';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Rows in the sample organisation that the sample data did not write, by table. */
export type Added = Record<string, number>;

export type RemoveResult =
  | { removed: false; reason: 'not-loaded' }
  /** Someone added their own rows to the sample organisation; removing would delete them too. */
  | { removed: false; reason: 'has-other-rows'; added: Added }
  | { removed: true; people: number };

interface OwnedTable {
  name: string;
  table: PgTable;
  organisation: PgColumn;
  /** The ids that say whose row it is: the ids in the primary key. */
  keys: PgColumn[];
}

const ORGANISATION_COLUMN = 'organisation_id';

// Read from the schema, not listed by hand, so a table added later is covered without a change here.
function ownedTables(): OwnedTable[] {
  return Object.values(schema).flatMap((table): OwnedTable[] => {
    if (!is(table, PgTable)) {
      return [];
    }
    const { name, columns, primaryKeys } = getTableConfig(table);
    const organisation = columns.find((column) => column.name === ORGANISATION_COLUMN);
    const inKey = [...columns.filter((c) => c.primary), ...primaryKeys.flatMap((k) => k.columns)];
    // A key can also hold a word, such as the source of a consent; only an id says who wrote it.
    const keys = inKey.filter((column) => column.columnType === 'PgUUID');
    return organisation ? [{ name, table, organisation, keys }] : [];
  });
}

const inSample = (owned: OwnedTable): SQL => eq(owned.organisation, SAMPLE_ORGANISATION_ID);
const notOurs = (column: PgColumn): SQL => notLike(sql`${column}::text`, `${SAMPLE_ID_PREFIX}%`);

async function rowsIn(tx: Transaction, owned: OwnedTable, where: SQL | undefined): Promise<number> {
  const [found] = await tx.select({ rows: count() }).from(owned.table).where(where);
  return found.rows;
}

// A row is the sample's own when every id in its primary key was made by the sample.
async function addedByOthers(tx: Transaction): Promise<Added> {
  const added: Added = {};
  for (const owned of ownedTables()) {
    const rows = await rowsIn(tx, owned, and(inSample(owned), or(...owned.keys.map(notOurs))));
    if (rows > 0) {
      added[owned.name] = rows;
    }
  }
  return added;
}

async function assertNothingLeft(tx: Transaction): Promise<void> {
  for (const owned of ownedTables()) {
    if ((await rowsIn(tx, owned, inSample(owned))) > 0) {
      // Thrown inside the transaction, so the organisation is put back.
      throw new SampleDataError(`${owned.name} keeps rows when their organisation is deleted`);
    }
  }
}

/**
 * Deletes the sample organisation; every table goes with it. Rows of any other organisation are
 * not touched. It stops, unless `force` is set, when the sample organisation holds rows the sample
 * data did not write, because deleting the organisation would delete those too.
 */
export async function removeSampleData(
  db: Database,
  { force = false }: { force?: boolean } = {},
): Promise<RemoveResult> {
  return db.transaction(async (tx) => {
    // Locked first: nobody can add a row to the organisation between the check and the delete.
    const [organisation] = await tx
      .select({ id: schema.organisations.id })
      .from(schema.organisations)
      .where(eq(schema.organisations.id, SAMPLE_ORGANISATION_ID))
      .for('update');
    if (!organisation) {
      return { removed: false, reason: 'not-loaded' };
    }
    const added = force ? {} : await addedByOthers(tx);
    if (Object.keys(added).length > 0) {
      return { removed: false, reason: 'has-other-rows', added };
    }
    const [held] = await tx
      .select({ people: count() })
      .from(schema.users)
      .where(eq(schema.users.organisationId, SAMPLE_ORGANISATION_ID));
    await tx.delete(schema.organisations).where(eq(schema.organisations.id, organisation.id));
    await assertNothingLeft(tx);
    return { removed: true, people: held.people };
  });
}
