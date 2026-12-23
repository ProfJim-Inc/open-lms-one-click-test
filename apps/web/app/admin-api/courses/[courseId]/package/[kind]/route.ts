import { forwardPackage, type AddedPackage } from '../../../../../_api/packages';
import { adminRoute } from '../../../../admin-route';

export const PUT = adminRoute<AddedPackage, { courseId: string; kind: string }>(
  ({ params }, request) => forwardPackage(request, params),
  { paths: true },
);
