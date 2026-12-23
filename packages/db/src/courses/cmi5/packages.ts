import { max } from 'drizzle-orm';
import { type AuditActor, recordAudit, type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import { type CourseRow } from '../authoring.js';
import { type PackageTarget, placePackage, type PlaceRefusal } from '../modules/packages.js';
import { packagesOf } from '../played.js';

const { cmi5PackageFiles, cmi5Packages } = schema;

export type Cmi5PackageRow = typeof cmi5Packages.$inferSelect;

export interface NewCmi5Package {
  id: string;
  courseId: string;
  /** Its place in a course made of modules. */
  target?: PackageTarget;
  title: string;
  structure: unknown;
  warnings: string[];
  totalBytes: number;
  storagePrefix: string;
  files: readonly { path: string; pathKey: string; size: number; contentType: string }[];
}

export type AddCmi5PackageResult =
  { status: 'added'; course: CourseRow; package: Cmi5PackageRow } | { status: PlaceRefusal };

const FILES_PER_INSERT = 1000;
const ofItem = (itemId: string | null) => (itemId === null ? {} : { itemId });

async function addFiles(tx: Transaction, packageId: string, files: NewCmi5Package['files']) {
  for (let at = 0; at < files.length; at += FILES_PER_INSERT) {
    const batch = files.slice(at, at + FILES_PER_INSERT);
    await tx.insert(cmi5PackageFiles).values(batch.map((file) => ({ ...file, packageId })));
  }
}

async function nextVersion(tx: Transaction, courseId: string, itemId: string | null) {
  const [{ latest }] = await tx
    .select({ latest: max(cmi5Packages.version) })
    .from(cmi5Packages)
    .where(packagesOf(cmi5Packages, courseId, itemId));
  return (latest ?? 0) + 1;
}

/** Makes an unpacked package the one its course, or an item of it, plays: that becomes cmi5. */
export async function addCmi5Package(
  db: Database,
  actor: AuditActor,
  added: NewCmi5Package,
): Promise<AddCmi5PackageResult> {
  const { files, target: _target, ...values } = added;
  return db.transaction(async (tx) => {
    const { organisationId } = actor;
    const placed = await placePackage(tx, { ...added, organisationId, actor, kind: 'cmi5' });
    if (placed.status !== 'placed') {
      return placed;
    }
    const { itemId } = placed;
    const version = await nextVersion(tx, added.courseId, itemId);
    const [row] = await tx
      .insert(cmi5Packages)
      .values({
        ...values,
        organisationId,
        itemId,
        version,
        fileCount: files.length,
        uploadedBy: actor.type === 'scim_token' ? null : actor.id,
      })
      .returning();
    await addFiles(tx, row.id, files);
    await recordAudit(tx, actor, {
      action: 'course.cmi5_package_added',
      targetId: added.courseId,
      details: { version: String(row.version), ...ofItem(itemId) },
    });
    return { status: 'added', course: placed.course, package: row };
  });
}
