import { type Deleted, deleted } from './audit-names.js';
import { id, oneOf } from './audit-roles.js';

const FIELDS = ['title', 'description'] as const;
const ASSIGNED_TO = ['person', 'group', 'unit', 'organisation'] as const;
const DUE_KINDS = ['none', 'fixed', 'relative'] as const;

interface PathUpdate {
  changed: (typeof FIELDS)[number][];
}
interface PathAssignment {
  assignmentId: string;
  kind: (typeof ASSIGNED_TO)[number];
  due: (typeof DUE_KINDS)[number];
}

export interface PathAuditDetails {
  'learning_path.created': Record<string, never>;
  'learning_path.updated': PathUpdate;
  'learning_path.deleted': Deleted;
  'learning_path.courses_set': Record<string, never>;
  'learning_path.assigned': PathAssignment;
  'learning_path.assignment_changed': PathAssignment;
  'learning_path.unassigned': PathAssignment;
}
type PathAction = keyof PathAuditDetails;

const none = (): Record<string, never> => ({});
const update = (given: PathUpdate): PathUpdate => ({
  changed: given.changed.map((field) => oneOf(FIELDS, field, 'a changed field')),
});
const assignment = (given: PathAssignment): PathAssignment => ({
  assignmentId: id(given.assignmentId),
  kind: oneOf(ASSIGNED_TO, given.kind, 'an assignment kind'),
  due: oneOf(DUE_KINDS, given.due, 'a due date kind'),
});

export const PATH_DETAILS: {
  [A in PathAction]: (given: PathAuditDetails[A]) => PathAuditDetails[A];
} = {
  'learning_path.created': none,
  'learning_path.updated': update,
  'learning_path.deleted': deleted,
  'learning_path.courses_set': none,
  'learning_path.assigned': assignment,
  'learning_path.assignment_changed': assignment,
  'learning_path.unassigned': assignment,
};

export const PATH_TARGETS: Record<PathAction, 'learning_path'> = {
  'learning_path.created': 'learning_path',
  'learning_path.updated': 'learning_path',
  'learning_path.deleted': 'learning_path',
  'learning_path.courses_set': 'learning_path',
  'learning_path.assigned': 'learning_path',
  'learning_path.assignment_changed': 'learning_path',
  'learning_path.unassigned': 'learning_path',
};
