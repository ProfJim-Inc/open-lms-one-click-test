import { listVideoUploads, startVideoUpload } from '../../../../_api/video-uploads';
import { adminRoute } from '../../../admin-route';

export const GET = adminRoute<unknown, { courseId: string }>(({ params }) =>
  listVideoUploads(params.courseId),
);

export const POST = adminRoute<unknown, { courseId: string }>(
  ({ params, body }) => startVideoUpload(params.courseId, body),
  { body: true },
);
