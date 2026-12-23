import { Cmi5Package, UploadedCmi5Item } from '@open-lms/contracts';
import { addCmi5Package, type Cmi5PackageRow, type Database } from '@open-lms/db';
import { CMI5_MANIFEST } from '../cmi5/course-structure.js';
import { type Api } from '../http/route.js';
import { type ObjectStore } from '../storage/object-store.js';
import { iso } from './course-shapes.js';
import { registerPackageUpload } from './package-upload.js';

const toPackage = (row: Cmi5PackageRow): Cmi5Package => ({
  id: row.id,
  courseId: row.courseId,
  version: row.version,
  title: row.title,
  fileCount: row.fileCount,
  totalBytes: row.totalBytes,
  warnings: row.warnings,
  createdAt: iso(row.createdAt),
});

export function registerCmi5PackageRoutes(api: Api, db: () => Database, store?: ObjectStore) {
  registerPackageUpload(api, db, store, {
    kind: 'cmi5',
    label: 'cmi5',
    manifest: CMI5_MANIFEST,
    add: (database, actor, stored, { title, course: structure, warnings }) =>
      addCmi5Package(database, actor, { ...stored, title, structure, warnings }),
    shape: Cmi5Package,
    itemShape: UploadedCmi5Item,
    toShape: toPackage,
  });
}
