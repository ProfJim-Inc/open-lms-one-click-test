import { type AuditActor, recordAudit, type Transaction } from '../audit.js';
import { COURSE_FIELDS, type CourseField } from '../audit-courses.js';
import { CONTENT_COLUMNS, type CourseRow } from './content-values.js';

const COLUMNS: Record<CourseField, readonly (keyof CourseRow)[]> = {
  title: ['title'],
  description: ['description'],
  category: ['category'],
  thumbnailUrl: ['thumbnailUrl'],
  content: CONTENT_COLUMNS,
};

/** Keeps a record of the fields a save changed. One that leaves the course as it was has none. */
export async function recordChange(
  tx: Transaction,
  actor: AuditActor,
  before: CourseRow,
  after: CourseRow,
): Promise<void> {
  const changed = COURSE_FIELDS.filter((field) =>
    COLUMNS[field].some((column) => before[column] !== after[column]),
  );
  if (changed.length > 0) {
    const details = { changed };
    await recordAudit(tx, actor, { action: 'course.updated', targetId: after.id, details });
  }
}

/** Keeps a record when the course had an uploaded video, which is now let go. */
export async function recordDetached(
  tx: Transaction,
  actor: AuditActor,
  id: string,
  video: string | null,
): Promise<void> {
  if (video !== null) {
    const details = { videoId: video };
    await recordAudit(tx, actor, { action: 'course.video_detached', targetId: id, details });
  }
}
