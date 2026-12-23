import { renewPlayback } from '../../../../../_api/learning';
import { learnerRoute } from '../../../../learner-route';

export const POST = learnerRoute<unknown, { attemptId: string }>(
  ({ params, body }) => renewPlayback(params.attemptId, body),
  { body: true },
);
