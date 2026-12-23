import { eq, isNull, type SQL } from 'drizzle-orm';
import { type PgColumn } from 'drizzle-orm/pg-core';
import { faultOf, FOREIGN_KEY_VIOLATION } from './db-fault.js';

const TRIES = 3;

/** Equal, with null equal to null. */
export const same = (column: PgColumn, value: string | null): SQL =>
  value === null ? isNull(column) : eq(column, value);

/**
 * Runs a "make it, or answer the one that is there" until it answers. `once` answers undefined when
 * the row was there at the insert and deleted before it could be read. `gone` says what is missing
 * when a foreign key fails: it was deleted between the look and the write.
 */
export async function createOnce<Result, Missing extends string>(
  once: () => Promise<Result | undefined>,
  gone: Readonly<Record<string, Missing>>,
): Promise<Result | { status: Missing }> {
  try {
    for (let tries = 0; tries < TRIES; tries += 1) {
      const result = await once();
      if (result) {
        return result;
      }
    }
  } catch (err) {
    const { code, constraint = '' } = faultOf(err);
    if (code === FOREIGN_KEY_VIOLATION && Object.hasOwn(gone, constraint)) {
      return { status: gone[constraint] };
    }
    throw err;
  }
  throw new Error('deleted each time it was found');
}
