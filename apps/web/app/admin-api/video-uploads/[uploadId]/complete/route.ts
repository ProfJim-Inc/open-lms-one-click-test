import { completeVideoUpload } from '../../../../_api/video-uploads';
import { adminRoute } from '../../../admin-route';

export const POST = adminRoute<unknown, { uploadId: string }>(({ params }) =>
  completeVideoUpload(params.uploadId),
);
