import { reportProgress } from '../../../../../_api/learning';
import { learnerRoute } from '../../../../learner-route';

export const POST = learnerRoute<unknown, { attemptId: string }>(
  ({ params, body }) => reportProgress(params.attemptId, body),
  { body: true },
);
