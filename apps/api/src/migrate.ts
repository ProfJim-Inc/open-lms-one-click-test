import { createDb, ensureSchemas, runMigrations, type Db } from '@open-lms/db';
import { extraSchemas } from './config.js';
import { reasonOf } from './errors.js';
import { logger } from './logger.js';

/** Creates configured schemas and applies pending migrations for the Helm Job and API startup. */
export async function migrate(db: Db): Promise<void> {
  await ensureSchemas(db, extraSchemas());
  await runMigrations(db);
}

async function main(): Promise<void> {
  const db = createDb();
  try {
    await migrate(db);
  } finally {
    await db.$client.end();
  }
}

if (import.meta.main) {
  try {
    await main();
    logger.info('migrations applied');
  } catch (error) {
    logger.error({ reason: reasonOf(error) }, 'migrations failed');
    process.exitCode = 1;
  }
}
