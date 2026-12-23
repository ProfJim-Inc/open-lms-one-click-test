import { launchItem } from '../../../../../../../_api/learning';
import { learnerRedirect } from '../../../../../../learner-route';
import { openAddress } from '../../../../../../open-address';

export const POST = learnerRedirect<{ courseId: string; itemId: string }>(
  async ({ courseId, itemId }) => openAddress(courseId, await launchItem(courseId, itemId), itemId),
);
