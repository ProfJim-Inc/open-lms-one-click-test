import { sql, type SQL } from 'drizzle-orm';
import { rowsOf } from '../courses/raw.js';
import { type Database } from '../sign-in.js';
import { missingOf, type Missing } from './target.js';
import { type RuleOfCourse } from './types.js';

export type RuleDryRun =
  { status: 'counted'; people: number; alreadyEnrolled: number } | { status: Missing };

// The same people as the matching branch of the view "enrolment_rule_matches".
function coveredBy({ organisationId, target }: RuleOfCourse): SQL {
  if (target.kind === 'group') {
    return sql`select m.user_id from group_members m where m.group_id = ${target.groupId}`;
  }
  if (target.kind === 'unit') {
    return sql`select m.user_id from org_unit_ancestors a
      join org_unit_members m on m.org_unit_id = a.descendant_id
      where a.ancestor_id = ${target.orgUnitId} and (${target.includeDescendants} or a.depth = 0)`;
  }
  return sql`select u.id as user_id from users u where u.organisation_id = ${organisationId}`;
}

/**
 * How many people the rule would cover now, and how many of them hold the course already. Reads
 * only, and takes no lock: people may move between this count and the saving of the rule.
 */
export async function dryRunEnrolmentRule(db: Database, rule: RuleOfCourse): Promise<RuleDryRun> {
  const missing = await missingOf(db, rule);
  if (missing) {
    return { status: missing };
  }
  const [counted] = await rowsOf<{ people: number; enrolled: number }>(
    db,
    sql`select count(*)::int as people, count(e.id)::int as enrolled
        from users u
        left join enrolments e
          on e.user_id = u.id and e.course_id = ${rule.courseId} and e.removed_at is null
        where u.organisation_id = ${rule.organisationId} and u.status <> 'deactivated'
          and u.id in (${coveredBy(rule)})`,
  );
  return { status: 'counted', people: counted.people, alreadyEnrolled: counted.enrolled };
}
