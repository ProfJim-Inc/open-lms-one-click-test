import { IMPORT_LIMITS } from '@open-lms/contracts';
import { ApiError } from '../../errors.js';
import { type RawBody } from '../../http/raw-body.js';

const WITHIN = 5 * 60 * 1000;

const tooLarge = () =>
  new ApiError('payload_too_large', `The file can be at most ${IMPORT_LIMITS.bytes} bytes`);

/**
 * The whole file, or a refusal once more than the limit has come. A length that says so at once is
 * not refused before reading: the sender would find the connection closed instead of the answer.
 */
export async function readUpload(raw: RawBody, limit: number = IMPORT_LIMITS.bytes) {
  const body = raw.open();
  // The server waits an hour for an upload. No file read here is large enough to need that.
  const tooSlow = setTimeout(() => {
    body.destroy(new ApiError('validation_failed', 'The file took too long to arrive'));
  }, WITHIN);
  try {
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of body as AsyncIterable<Buffer>) {
      length += chunk.length;
      if (length > limit) {
        throw tooLarge();
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } finally {
    clearTimeout(tooSlow);
  }
}
