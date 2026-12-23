import { launchItem } from '../../../../../../../_api/learning';
import { learnerRoute } from '../../../../../../learner-route';

export const POST = learnerRoute<unknown, { courseId: string; itemId: string }>(({ params }) =>
  launchItem(params.courseId, params.itemId),
);
