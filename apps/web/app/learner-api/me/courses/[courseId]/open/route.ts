import { launchCourse } from '../../../../../_api/learning';
import { learnerRedirect } from '../../../../learner-route';
import { openAddress } from '../../../../open-address';

export const POST = learnerRedirect<{ courseId: string }>(async ({ courseId }) =>
  openAddress(courseId, await launchCourse(courseId)),
);
