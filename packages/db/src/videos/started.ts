import { type CourseRow } from '../courses/authoring.js';

/** Whether an uploaded video would make the course something else than it is. */
export const changesKind = (kind: CourseRow['kind']): boolean => kind !== null && kind !== 'video';
