export const SQLSTATE = {
  foreignKey: '23503',
  unique: '23505',
  deadlock: '40P01',
} as const;

interface DriverError {
  code?: unknown;
  constraint?: unknown;
  cause?: DriverError;
}

// The driver's error, or Drizzle's around it.
function driverError(err: unknown): DriverError {
  const top = (err ?? {}) as DriverError;
  return typeof top.code === 'string' ? top : (top.cause ?? {});
}

export const sqlStateOf = (err: unknown): unknown => driverError(err).code;

export const constraintOf = (err: unknown): unknown => driverError(err).constraint;

/**
 * Runs a statement that is safe to repeat, once more when Postgres stopped it to break a deadlock
 * (two changes that each wait for a row the other holds).
 */
export async function retryOnDeadlock<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (sqlStateOf(err) !== SQLSTATE.deadlock) {
      throw err;
    }
    return run();
  }
}
