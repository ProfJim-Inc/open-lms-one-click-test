import { z } from 'zod';
import { pageOf, PageQuery } from '../courses/paging.js';
import { EnrolmentRule, EnrolmentRuleTarget } from '../enrolment-rules.js';

/** The longest relative due date, in days. */
export const MAX_DUE_DAYS = 3650;

const Id = z.guid();

const PersonTarget = z.strictObject({ kind: z.literal('person'), userId: Id });

/** Who is given a path: one person, or whoever a group, a unit or the organisation holds. */
export const AssignmentTarget = z.discriminatedUnion('kind', [
  PersonTarget,
  ...EnrolmentRuleTarget.options,
]);
export type AssignmentTarget = z.infer<typeof AssignmentTarget>;

const NamedTarget = z.discriminatedUnion('kind', [
  PersonTarget.extend({ name: z.string() }),
  ...EnrolmentRule.shape.target.options,
]);

const FIRST_YEAR = 2000;
const LAST_YEAR = 2999;

// The database and the pages ordered by due date take these years, whatever the offset says.
const DueInstant = z.iso.datetime({ offset: true }).refine((at) => {
  const year = new Date(at).getUTCFullYear();
  return year >= FIRST_YEAR && year <= LAST_YEAR;
}, `The due date has to be between the years ${FIRST_YEAR} and ${LAST_YEAR}`);

/**
 * `fixed`: one instant for everyone, with its offset, kept in UTC; it must be later than now.
 * `relative`: this many days of 24 hours after each person is given the path.
 */
export const DueDate = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({ kind: z.literal('fixed'), at: DueInstant }),
  z.strictObject({
    kind: z.literal('relative'),
    days: z.number().int().min(1).max(MAX_DUE_DAYS),
  }),
]);
export type DueDate = z.infer<typeof DueDate>;

export const AssignmentParams = z.object({ pathId: Id, assignmentId: Id });
export type AssignmentParams = z.infer<typeof AssignmentParams>;

export const NewAssignmentBody = z.strictObject({ target: AssignmentTarget, due: DueDate });
export type NewAssignmentBody = z.infer<typeof NewAssignmentBody>;

/** A new due date for everyone the assignment gives the path to. */
export const ChangeAssignmentBody = z.strictObject({ due: DueDate });
export type ChangeAssignmentBody = z.infer<typeof ChangeAssignmentBody>;

export const Assignment = z.object({
  id: Id,
  pathId: Id,
  target: NamedTarget,
  due: DueDate,
  createdAt: z.iso.datetime(),
});
export type Assignment = z.infer<typeof Assignment>;

/** `created` is false when the path was given to this target already and nothing changed. */
export const AssignmentSaved = Assignment.extend({ created: z.boolean() });
export type AssignmentSaved = z.infer<typeof AssignmentSaved>;

export const AssignmentsQuery = PageQuery;
export type AssignmentsQuery = z.infer<typeof AssignmentsQuery>;

export const AssignmentsPage = pageOf(Assignment);
export type AssignmentsPage = z.infer<typeof AssignmentsPage>;
