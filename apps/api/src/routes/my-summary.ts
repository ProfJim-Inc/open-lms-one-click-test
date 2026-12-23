import { MyLearningSummary, SUMMARY_MONTHS, SUMMARY_RECENT } from '@open-lms/contracts';
import { readMySummary, type Database } from '@open-lms/db';
import { type Api } from '../http/route.js';

/** What my own courses add up to. The person is the one signed in, never one the request names. */
export function registerMySummary(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: '/me/progress/summary',
    access: 'signed-in',
    response: MyLearningSummary,
    handler: async ({ principal }) => {
      const asOf = new Date();
      const { recent, ...figures } = await readMySummary(db(), {
        organisationId: principal.organisationId,
        userId: principal.id,
        asOf,
        months: SUMMARY_MONTHS,
        recent: SUMMARY_RECENT,
      });
      return {
        asOf: asOf.toISOString(),
        ...figures,
        recent: recent.map((course) => ({
          ...course,
          lastActivityAt: course.lastActivityAt.toISOString(),
        })),
      };
    },
  });
}
