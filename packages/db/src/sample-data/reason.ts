/** Raised by the sample data itself, with a message written here that is safe to print. */
export class SampleDataError extends Error {}

interface Coded {
  code?: unknown;
  constraint?: unknown;
  cause?: unknown;
}

const KNOWN: Record<string, string> = {
  '42P01':
    'the tables are not there yet. Start the API once with MIGRATE_ON_START=true, as the compose install does, so it applies the migrations',
  '28P01': 'the database refused the user name or password',
  '3D000': 'that database does not exist',
  ECONNREFUSED: 'the database did not answer',
  ENOTFOUND: 'the database host was not found',
};

// Drizzle wraps the driver's error, so the code can be a few causes down.
function coded(err: unknown): Coded | undefined {
  let current = err;
  for (let depth = 0; depth < 5 && current !== null && typeof current === 'object'; depth += 1) {
    if (typeof (current as Coded).code === 'string') {
      return current as Coded;
    }
    current = (current as Coded).cause;
  }
  return undefined;
}

/**
 * Why a command failed, safe to print. A database error is told by its code and constraint, never
 * by its message, which can quote the statement, a value in it or the address it connected to.
 */
export function reasonOf(err: unknown): string {
  if (err instanceof SampleDataError) {
    return err.message;
  }
  const found = coded(err);
  if (!found) {
    return 'something unexpected went wrong';
  }
  const code = found.code as string;
  const constraint = typeof found.constraint === 'string' ? ` (${found.constraint})` : '';
  return KNOWN[code] ?? `the database answered error ${code}${constraint}`;
}
