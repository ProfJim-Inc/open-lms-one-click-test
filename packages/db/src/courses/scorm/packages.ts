import { max } from 'drizzle-orm';
import { type AuditActor, recordAudit, type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import { type CourseRow } from '../authoring.js';
import { type PackageTarget, placePackage, type PlaceRefusal } from '../modules/packages.js';
import { packagesOf } from '../played.js';

const { scormPackageFiles, scormPackages } = schema;

export type ScormPackageRow = typeof scormPackages.$inferSelect;
export type ScormVersionName = ScormPackageRow['scormVersion'];

export interface NewScormFile {
  path: string;
  pathKey: string;
  size: number;
  contentType: string;
}

export interface NewScormPackage {
  id: string;
  courseId: string;
  /** Its place in a course made of modules. */
  target?: PackageTarget;
  scormVersion: ScormVersionName;
  title: string;
  launchHref: string;
  settings: Record<string, unknown>;
  warnings: string[];
  totalBytes: number;
  storagePrefix: string;
  files: readonly NewScormFile[];
}

export type AddScormPackageResult =
  { status: 'added'; course: CourseRow; package: ScormPackageRow } | { status: PlaceRefusal };

const FILES_PER_INSERT = 1000;
const ofItem = (itemId: string | null) => (itemId === null ? {} : { itemId });

async function addFiles(tx: Transaction, packageId: string, files: readonly NewScormFile[]) {
  for (let at = 0; at < files.length; at += FILES_PER_INSERT) {
    const batch = files.slice(at, at + FILES_PER_INSERT);
    await tx.insert(scormPackageFiles).values(batch.map((file) => ({ ...file, packageId })));
  }
}

async function nextVersion(tx: Transaction, courseId: string, itemId: string | null) {
  const [{ latest }] = await tx
    .select({ latest: max(scormPackages.version) })
    .from(scormPackages)
    .where(packagesOf(scormPackages, courseId, itemId));
  return (latest ?? 0) + 1;
}

/** Makes an unpacked package the one its course, or an item of it, plays: that becomes SCORM. */
export async function addScormPackage(
  db: Database,
  actor: AuditActor,
  added: NewScormPackage,
): Promise<AddScormPackageResult> {
  const { files, target: _target, ...values } = added;
  return db.transaction(async (tx) => {
    const { organisationId } = actor;
    const placed = await placePackage(tx, { ...added, organisationId, actor, kind: 'scorm' });
    if (placed.status !== 'placed') {
      return placed;
    }
    const { itemId } = placed;
    const version = await nextVersion(tx, added.courseId, itemId);
    const [row] = await tx
      .insert(scormPackages)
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
      action: 'course.scorm_package_added',
      targetId: added.courseId,
      details: { version: String(row.version), scormVersion: row.scormVersion, ...ofItem(itemId) },
    });
    return { status: 'added', course: placed.course, package: row };
  });
}
