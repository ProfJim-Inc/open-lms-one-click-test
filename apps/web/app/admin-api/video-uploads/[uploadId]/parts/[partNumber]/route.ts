import { forwardPart } from '../../../../../_api/video-parts';
import { adminRoute } from '../../../../admin-route';

export const PUT = adminRoute<unknown, { uploadId: string; partNumber: string }>(
  ({ params }, request) => forwardPart(request, params),
);
