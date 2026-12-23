export interface DbFault {
  /** The SQLSTATE Postgres answered with. */
  code?: string;
  /** The constraint that refused the write: a real one, or the name a trigger raised with. */
  constraint?: string;
}

/** What Postgres said about a failed statement. Drizzle wraps it, so it is looked for in the causes. */
export function faultOf(err: unknown): DbFault {
  let current = err;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    const { code, constraint } = current as Error & DbFault;
    if (typeof code === 'string') {
      return { code, constraint: typeof constraint === 'string' ? constraint : undefined };
    }
    current = current.cause;
  }
  return {};
}

export const FOREIGN_KEY_VIOLATION = '23503';
