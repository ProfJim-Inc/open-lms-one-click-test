import { desc, eq, sql } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { packagesOf } from '../played.js';
import { type NewXapiDocument, saveXapiDocument } from './documents.js';
import { type Cmi5PackageRow } from './packages.js';
import { addXapiStatements, type NewXapiStatement } from './statements.js';

const { cmi5Launches, cmi5Packages, cmi5Registrations } = schema;

export interface NewCmi5Launch {
  organisationId: string;
  userId: string;
  courseId: string;
  /** Null for a course without modules. */
  itemId: string | null;
  attemptId: string;
  launchId: string;
  validForSeconds: number;
}

/** What to store for a launch, decided by the caller from what the attempt already has. */
export interface Cmi5Opening {
  registrationId: string;
  record: unknown;
  tokenHash: string;
  grantId: string;
  grant: unknown;
  statements: readonly NewXapiStatement[];
  /** The document the content reads first. */
  launchData: { stateId: string; document: NewXapiDocument };
}

/** `record` is the registration's, or undefined when the attempt has none yet. */
export type OpenCmi5<O extends Cmi5Opening> = (
  chosen: Cmi5PackageRow,
  record: unknown,
) => Promise<O>;

async function begun(tx: Transaction, attemptId: string) {
  const [found] = await tx
    .select({ record: cmi5Registrations.record, package: cmi5Packages })
    .from(cmi5Registrations)
    .innerJoin(cmi5Packages, eq(cmi5Packages.id, cmi5Registrations.packageId))
    .where(eq(cmi5Registrations.attemptId, attemptId));
  return found;
}

async function newestPackage(
  tx: Transaction,
  { courseId, itemId }: NewCmi5Launch,
): Promise<Cmi5PackageRow> {
  const [newest] = await tx
    .select()
    .from(cmi5Packages)
    .where(packagesOf(cmi5Packages, courseId, itemId))
    .orderBy(desc(cmi5Packages.version))
    .limit(1);
  if (!newest) {
    throw new Error('a cmi5 course or item has no package');
  }
  return newest;
}

/** Opens a cmi5 session in the launch's own transaction, which holds the attempt. */
export async function openCmi5Launch<O extends Cmi5Opening>(
  tx: Transaction,
  launch: NewCmi5Launch,
  open: OpenCmi5<O>,
): Promise<{ opening: O; expiresAt: Date }> {
  const { attemptId, organisationId, userId } = launch;
  const before = await begun(tx, attemptId);
  const chosen = before?.package ?? (await newestPackage(tx, launch));
  const opening = await open(chosen, before?.record);
  const { registrationId, record } = opening;
  await tx
    .insert(cmi5Registrations)
    .values({ id: registrationId, attemptId, organisationId, packageId: chosen.id, record })
    .onConflictDoUpdate({ target: cmi5Registrations.attemptId, set: { record } });
  await addXapiStatements(tx, { organisationId, registrationId }, opening.statements);
  const { stateId, document } = opening.launchData;
  await saveXapiDocument(tx, { userId, registrationId }, stateId, document);
  const [{ expiresAt }] = await tx
    .insert(cmi5Launches)
    .values({
      id: launch.launchId,
      registrationId,
      tokenHash: opening.tokenHash,
      grantId: opening.grantId,
      grant: opening.grant,
      expiresAt: sql`now() + make_interval(secs => ${launch.validForSeconds})`,
    })
    .returning({ expiresAt: cmi5Launches.expiresAt });
  return { opening, expiresAt };
}
