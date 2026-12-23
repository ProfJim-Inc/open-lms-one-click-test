import { randomUUID } from 'node:crypto';
import { type ZodType } from 'zod';
import { type CourseModules } from '@open-lms/contracts';
import { type AuditActor, type Database, type PlaceRefusal } from '@open-lms/db';
import { ApiError, reasonOf } from '../errors.js';
import { type Log } from '../http/request-context.js';
import { type RawBody } from '../http/raw-body.js';
import { collisionKey } from '../scorm/package/entry-name.js';
import {
  type ImportedPackage,
  importPackage,
  type Launchable,
  type PackageManifest,
  packagePrefix,
} from '../scorm/package/import.js';
import { DEFAULT_LIMITS } from '../scorm/package/limits.js';
import { PackageRefused } from '../scorm/package/problems.js';
import { receiveUpload } from '../scorm/package/receive.js';
import { type ObjectStore } from '../storage/object-store.js';
import { type Place, refusedPlace } from './package-place.js';

/** What the record of every package holds, of whichever kind. */
export interface StoredPackage extends Place {
  id: string;
  totalBytes: number;
  storagePrefix: string;
  files: { path: string; pathKey: string; size: number; contentType: string }[];
}

export interface PackageRow {
  id: string;
  itemId: string | null;
  version: number;
  fileCount: number;
}

type Added<R> = { status: 'added'; package: R } | { status: PlaceRefusal };

/** The answer to an upload into a course made of modules. */
export interface UploadedItem<S> {
  itemId: string;
  package: S;
  course: CourseModules;
}

/** One kind of package a course can be given. */
export interface PackageUpload<L extends Launchable, R extends PackageRow, S> {
  kind: 'scorm' | 'cmi5';
  /** What people call the kind. */
  label: string;
  manifest: PackageManifest<L>;
  add: (db: Database, actor: AuditActor, stored: StoredPackage, launch: L) => Promise<Added<R>>;
  shape: ZodType<S, S>;
  itemShape: ZodType<UploadedItem<S>, UploadedItem<S>>;
  toShape: (row: R) => NoInfer<S>;
}

interface Target extends Place {
  store: ObjectStore;
  actor: AuditActor;
  log: Log;
}

const refusal = ({ code, problems }: PackageRefused): ApiError =>
  new ApiError(
    code === 'too_large' ? 'payload_too_large' : 'package_refused',
    problems[0].message,
    problems.map((problem) => ({ path: problem.code, message: problem.message })),
  );

const leftover =
  (kind: string, { log, courseId }: Target, packageId: string) =>
  (err: unknown): void =>
    log({
      level: 'error',
      msg: `${kind} files left behind`,
      courseId,
      packageId,
      error: reasonOf(err),
    });

const storedAs = (
  ids: Pick<StoredPackage, 'id' | 'courseId' | 'target' | 'storagePrefix'>,
  { files, totalBytes }: ImportedPackage<Launchable>,
): StoredPackage => ({
  ...ids,
  totalBytes,
  files: files.map(({ name, size, contentType }) => ({
    path: name,
    pathKey: collisionKey(name),
    size,
    contentType,
  })),
});

/** Unpacks an upload and puts it in its place. Files no record points to are removed. */
async function addPackage<L extends Launchable, R extends PackageRow, S>(
  upload: PackageUpload<L, R, S>,
  db: Database,
  into: Target,
  body: RawBody,
): Promise<R> {
  const { actor, courseId, store } = into;
  const id = randomUUID();
  const prefix = packagePrefix(upload.kind, actor.organisationId, courseId, id);
  const onLeftover = leftover(upload.kind, into, id);
  const received = await receiveUpload(body, DEFAULT_LIMITS.maxUploadBytes);
  const imported = await importPackage({
    zipPath: received.path,
    manifest: upload.manifest,
    store,
    prefix,
    onLeftover,
  }).finally(() => received.discard());
  let kept = false;
  try {
    const { target } = into;
    const stored = storedAs({ id, courseId, target, storagePrefix: prefix }, imported);
    const result = await upload.add(db, actor, stored, imported.launch);
    if (result.status !== 'added') {
      throw refusedPlace(result.status);
    }
    kept = true;
    return result.package;
  } finally {
    if (!kept) {
      await store.deletePrefix(prefix).catch(onLeftover);
    }
  }
}

/** Adds the package, puts it in the log, and turns a refusal into an answer. */
export async function takeIn<L extends Launchable, R extends PackageRow, S>(
  upload: PackageUpload<L, R, S>,
  db: Database,
  target: Target,
  body: RawBody,
): Promise<R> {
  const { log, courseId } = target;
  try {
    const row = await addPackage(upload, db, target, body);
    const { id: packageId, itemId, version, fileCount } = row;
    const msg = `${upload.kind} package added`;
    const item = itemId === null ? {} : { itemId };
    log({ level: 'info', msg, courseId, ...item, packageId, version, fileCount });
    return row;
  } catch (err) {
    throw told(upload.kind, target, err);
  }
}

function told(kind: string, { log, courseId }: Target, err: unknown): unknown {
  if (!(err instanceof PackageRefused)) {
    return err;
  }
  log({ level: 'info', msg: `${kind} package refused`, courseId, code: err.code });
  return refusal(err);
}
