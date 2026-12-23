import { removeConnection } from '../../../../_api/connections';
import { learnerRoute } from '../../../learner-route';

export const DELETE = learnerRoute<null, { provider: string }>(({ params }) =>
  removeConnection(params.provider),
);
