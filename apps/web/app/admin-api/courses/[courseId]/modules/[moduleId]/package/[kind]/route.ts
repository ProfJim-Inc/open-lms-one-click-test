import { forwardItemPackage, type AddedItem } from '../../../../../../../_api/packages';
import { adminRoute } from '../../../../../../admin-route';

export const PUT = adminRoute<AddedItem, { courseId: string; moduleId: string; kind: string }>(
  ({ params }, request) => forwardItemPackage(request, params),
  { paths: true },
);
