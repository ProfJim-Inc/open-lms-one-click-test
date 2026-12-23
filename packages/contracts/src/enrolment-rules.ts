import { z } from 'zod';
import { pageOf, PageQuery } from './courses/paging.js';

export const ENROLMENT_RULE_KINDS = ['group', 'unit', 'organisation'] as const;

const Id = z.guid().toLowerCase();
const Count = z.number().int().min(0);

const GroupTarget = z.strictObject({ kind: z.literal('group'), groupId: Id });
// No default: whether the units below count is a choice the caller makes each time.
const UnitTarget = z.strictObject({
  kind: z.literal('unit'),
  orgUnitId: Id,
  includeDescendants: z.boolean(),
});
const OrganisationTarget = z.strictObject({ kind: z.literal('organisation') });

/** Who a rule enrols: a group, a unit with or without the units below it, or everyone. */
export const EnrolmentRuleTarget = z.discriminatedUnion('kind', [
  GroupTarget,
  UnitTarget,
  OrganisationTarget,
]);
export type EnrolmentRuleTarget = z.infer<typeof EnrolmentRuleTarget>;

export const NewEnrolmentRuleBody = z.strictObject({ target: EnrolmentRuleTarget });
export type NewEnrolmentRuleBody = z.infer<typeof NewEnrolmentRuleBody>;

export const CourseRulesParams = z.object({ courseId: Id });
export type CourseRulesParams = z.infer<typeof CourseRulesParams>;

export const EnrolmentRuleParams = z.object({ courseId: Id, ruleId: Id });
export type EnrolmentRuleParams = z.infer<typeof EnrolmentRuleParams>;

export const EnrolmentRulesQuery = PageQuery;
export type EnrolmentRulesQuery = z.infer<typeof EnrolmentRulesQuery>;

const Named = { name: z.string() };

export const EnrolmentRule = z.object({
  id: Id,
  courseId: Id,
  target: z.discriminatedUnion('kind', [
    GroupTarget.extend(Named),
    UnitTarget.extend(Named),
    OrganisationTarget,
  ]),
  createdAt: z.iso.datetime(),
});
export type EnrolmentRule = z.infer<typeof EnrolmentRule>;

/** `created` is false when the course had this rule already and nothing changed. */
export const EnrolmentRuleSaved = EnrolmentRule.extend({ created: z.boolean() });
export type EnrolmentRuleSaved = z.infer<typeof EnrolmentRuleSaved>;

export const EnrolmentRulesPage = pageOf(EnrolmentRule);
export type EnrolmentRulesPage = z.infer<typeof EnrolmentRulesPage>;

/** What saving the rule would do now. A count, not a promise: people move in the meantime. */
export const EnrolmentRuleDryRun = z.object({
  /** People the target covers who are not deactivated. */
  people: Count,
  /** Of those, the ones who hold the course already. */
  alreadyEnrolled: Count,
  wouldEnrol: Count,
});
export type EnrolmentRuleDryRun = z.infer<typeof EnrolmentRuleDryRun>;
