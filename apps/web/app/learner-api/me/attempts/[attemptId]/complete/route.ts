import { confirmCompletion } from '../../../../../_api/learning';
import { learnerRoute } from '../../../../learner-route';

export const POST = learnerRoute<unknown, { attemptId: string }>(({ params }) =>
  confirmCompletion(params.attemptId),
);
