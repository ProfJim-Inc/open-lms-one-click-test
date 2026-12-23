import { ScormPackage, UploadedScormItem } from '@open-lms/contracts';
import { addScormPackage, type Database, type ScormPackageRow } from '@open-lms/db';
import { type Api } from '../http/route.js';
import { SCORM_MANIFEST } from '../scorm/package/manifest.js';
import { type ObjectStore } from '../storage/object-store.js';
import { iso } from './course-shapes.js';
import { registerPackageUpload } from './package-upload.js';

const toPackage = (row: ScormPackageRow): ScormPackage => ({
  id: row.id,
  courseId: row.courseId,
  version: row.version,
  scormVersion: row.scormVersion,
  title: row.title,
  fileCount: row.fileCount,
  totalBytes: row.totalBytes,
  warnings: row.warnings,
  createdAt: iso(row.createdAt),
});

export function registerScormPackageRoutes(api: Api, db: () => Database, store?: ObjectStore) {
  registerPackageUpload(api, db, store, {
    kind: 'scorm',
    label: 'SCORM',
    manifest: SCORM_MANIFEST,
    add: (database, actor, stored, { title, launchHref, settings, warnings }) =>
      addScormPackage(database, actor, {
        ...stored,
        scormVersion: settings.scormVersion,
        title,
        launchHref,
        settings: { ...settings },
        warnings,
      }),
    shape: ScormPackage,
    itemShape: UploadedScormItem,
    toShape: toPackage,
  });
}
