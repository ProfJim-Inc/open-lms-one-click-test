import { MAX_VIDEO_PARTS, VIDEO_PART_BYTES } from '@open-lms/contracts';
import { type UploadLimits } from '@open-lms/db';

const DEFAULT_MAX_BYTES = 20 * 1024 ** 3;
const CEILING = VIDEO_PART_BYTES * MAX_VIDEO_PARTS;

/** VIDEO_MAX_BYTES is the largest video an install takes: 20 GiB unless it says otherwise. */
export function videoLimits(env: Record<string, string | undefined> = {}): UploadLimits {
  const given = env.VIDEO_MAX_BYTES;
  const maxBytes = given ? Number(given) : DEFAULT_MAX_BYTES;
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > CEILING) {
    throw new Error(`VIDEO_MAX_BYTES must be a whole number of bytes from 1 to ${CEILING}`);
  }
  return { maxBytes, partSize: VIDEO_PART_BYTES, openPerCourse: 3, openPerOrganisation: 20 };
}
