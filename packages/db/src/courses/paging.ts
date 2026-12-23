export interface Page<Row, Key> {
  items: Row[];
  /** Where the next page starts, or null on the last page. */
  next: Key | null;
}

/** `rows` holds one row more than `limit` when there is a next page. */
export function toPage<Row, Key>(rows: Row[], limit: number, keyOf: (row: Row) => Key) {
  const items = rows.slice(0, limit);
  const more = rows.length > limit && items.length > 0;
  return { items, next: more ? keyOf(items[items.length - 1]) : null } satisfies Page<Row, Key>;
}

/** Makes `%`, `_` and `\` in a search mean themselves inside a LIKE pattern. */
export function likePattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

interface DriverError {
  code?: string;
  cause?: DriverError;
}

const FOREIGN_KEY_VIOLATION = '23503';

export function isForeignKeyViolation(err: unknown): boolean {
  const failure = (err ?? {}) as DriverError;
  return (failure.code ?? failure.cause?.code) === FOREIGN_KEY_VIOLATION;
}
