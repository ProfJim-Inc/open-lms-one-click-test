import { type AuditActor } from '../audit.js';

export interface PathCourseRecord {
  id: string;
  title: string;
  published: boolean;
}

export interface PathRecord {
  id: string;
  title: string;
  description: string | null;
  courseCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PathWithCourses extends PathRecord {
  courses: PathCourseRecord[];
}

/** The last path of a page, by title. */
export interface PathKey {
  title: string;
  id: string;
}

export interface PathChanges {
  title?: string;
  description?: string | null;
}

export type AssignmentTargetValues =
  | { kind: 'person'; userId: string }
  | { kind: 'group'; groupId: string }
  | { kind: 'unit'; orgUnitId: string; includeDescendants: boolean }
  | { kind: 'organisation' };

export type NamedAssignmentTarget =
  | { kind: 'person'; userId: string; name: string }
  | { kind: 'group'; groupId: string; name: string }
  | { kind: 'unit'; orgUnitId: string; includeDescendants: boolean; name: string }
  | { kind: 'organisation' };

/** `fixed.at` is an ISO 8601 instant with its offset; it is stored as the same instant in UTC. */
export type DueValues =
  { kind: 'none' } | { kind: 'fixed'; at: string } | { kind: 'relative'; days: number };

export interface AssignmentRecord {
  id: string;
  pathId: string;
  target: NamedAssignmentTarget;
  due: DueValues;
  createdAt: Date;
}

/** The last assignment of a page: when it was made, as text to the microsecond. */
export interface AssignmentKey {
  at: string;
  id: string;
}

/** Who makes a change, for its audit record. */
export type PathActor = AuditActor & { type?: 'person' };
