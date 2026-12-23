import { finishConnection } from '../../../../_api/connections';
import { learnerRoute } from '../../../learner-route';

export const POST = learnerRoute(({ body }) => finishConnection(body), { body: true });
