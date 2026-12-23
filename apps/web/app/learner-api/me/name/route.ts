import { changeMyName } from '../../../_api/my-name';
import { learnerRoute } from '../../learner-route';

export const POST = learnerRoute(({ body }) => changeMyName(body), { body: true });
