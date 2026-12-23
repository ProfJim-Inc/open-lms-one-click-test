import { cancelVideoUpload, readVideoUpload } from '../../../_api/video-uploads';
import { adminRoute } from '../../admin-route';

export const GET = adminRoute<unknown, { uploadId: string }>(({ params }) =>
  readVideoUpload(params.uploadId),
);

export const DELETE = adminRoute<unknown, { uploadId: string }>(({ params }) =>
  cancelVideoUpload(params.uploadId),
);
