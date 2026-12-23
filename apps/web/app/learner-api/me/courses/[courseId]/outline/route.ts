import { readMyOutline } from '../../../../../_api/learning';
import { learnerRoute } from '../../../../learner-route';

export const GET = learnerRoute<unknown, { courseId: string }>(({ params }) =>
  readMyOutline(params.courseId),
);
