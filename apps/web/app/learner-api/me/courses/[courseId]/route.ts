import { readMyCourse } from '../../../../_api/learning';
import { learnerRoute } from '../../../learner-route';

export const GET = learnerRoute<unknown, { courseId: string }>(({ params }) =>
  readMyCourse(params.courseId),
);
