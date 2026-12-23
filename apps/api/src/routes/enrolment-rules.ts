import { z } from 'zod';
import {
  CourseRulesParams,
  EnrolmentRuleDryRun,
  EnrolmentRuleParams,
  EnrolmentRuleSaved,
  EnrolmentRulesPage,
  EnrolmentRulesQuery,
  NewEnrolmentRuleBody,
  type EnrolmentRule,
  type EnrolmentRuleTarget,
} from '@open-lms/contracts';
import {
  createEnrolmentRule,
  deleteEnrolmentRule,
  dryRunEnrolmentRule,
  listEnrolmentRules,
  type Database,
  type RuleRecord,
} from '@open-lms/db';
import { decodeCursor, encodeCursor } from '../cursor.js';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { EnrolmentListKey, iso, noSuchCourse } from './course-shapes.js';

const ACCESS = 'enrolments.manage';
const RULES = '/courses/:courseId/enrolment-rules';

const toRule = (rule: RuleRecord): EnrolmentRule => ({ ...rule, createdAt: iso(rule.createdAt) });

function missing(what: 'course_not_found' | 'target_not_found', target: EnrolmentRuleTarget) {
  if (what === 'course_not_found') {
    return noSuchCourse();
  }
  return new ApiError(
    'not_found',
    target.kind === 'group' ? 'There is no such group' : 'There is no such unit',
  );
}

function registerList(api: Api, db: () => Database): void {
  /** The rules that enrol people into the course, oldest first. */
  api.route({
    method: 'get',
    path: RULES,
    access: ACCESS,
    params: CourseRulesParams,
    query: EnrolmentRulesQuery,
    response: EnrolmentRulesPage,
    errors: ['not_found'],
    handler: async ({ principal, params, query }) => {
      const page = await listEnrolmentRules(db(), {
        organisationId: principal.organisationId,
        courseId: params.courseId,
        after: decodeCursor(EnrolmentListKey, query.cursor),
        limit: query.limit,
      });
      if (!page) {
        throw noSuchCourse();
      }
      return { items: page.items.map(toRule), nextCursor: encodeCursor(page.next) };
    },
  });
}

function registerDryRun(api: Api, db: () => Database): void {
  /** How many people a rule would enrol now, without saving it. Nothing is written. */
  api.route({
    method: 'post',
    path: `${RULES}/dry-run`,
    access: ACCESS,
    params: CourseRulesParams,
    body: NewEnrolmentRuleBody,
    response: EnrolmentRuleDryRun,
    errors: ['not_found'],
    handler: async ({ principal, params, body }) => {
      const { organisationId } = principal;
      const result = await dryRunEnrolmentRule(db(), { organisationId, ...params, ...body });
      if (result.status !== 'counted') {
        throw missing(result.status, body.target);
      }
      const { people, alreadyEnrolled } = result;
      return { people, alreadyEnrolled, wouldEnrol: people - alreadyEnrolled };
    },
  });
}

export function registerEnrolmentRuleRoutes(api: Api, db: () => Database): void {
  registerList(api, db);
  registerDryRun(api, db);

  /**
   * Saves a rule and enrols everyone it covers before answering. From then on people are enrolled
   * as they come to match and lose the course as they stop to, unless something else holds it.
   */
  api.route({
    method: 'post',
    path: RULES,
    access: ACCESS,
    params: CourseRulesParams,
    body: NewEnrolmentRuleBody,
    response: EnrolmentRuleSaved,
    status: (saved) => (saved.created ? 201 : 200),
    statuses: [201, 200],
    errors: ['not_found', 'conflict'],
    handler: async ({ principal, requestId, params, body }) => {
      const actor = actorOf(principal, requestId);
      const result = await createEnrolmentRule(db(), actor, { ...params, ...body });
      if (!('rule' in result)) {
        throw missing(result.status, body.target);
      }
      return { ...toRule(result.rule), created: result.status === 'created' };
    },
  });

  /** Deletes a rule. People only it covered lose the course; what they did stays recorded. */
  api.route({
    method: 'delete',
    path: `${RULES}/:ruleId`,
    access: ACCESS,
    params: EnrolmentRuleParams,
    response: z.null(),
    status: 204,
    errors: ['not_found', 'conflict'],
    handler: async ({ principal, requestId, params }) => {
      const actor = actorOf(principal, requestId);
      if ((await deleteEnrolmentRule(db(), actor, params)) === 'not_found') {
        throw new ApiError('not_found', 'There is no such rule on this course');
      }
      return null;
    },
  });
}
