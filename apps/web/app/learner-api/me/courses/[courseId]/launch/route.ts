import { launchCourse } from '../../../../../_api/learning';
import { learnerRoute } from '../../../../learner-route';

export const POST = learnerRoute<unknown, { courseId: string }>(({ params }) =>
  launchCourse(params.courseId),
);
