import { PICTURE_MAX_BYTES, type PictureBody, type PictureType } from '@open-lms/contracts';
import { ApiError } from '../errors.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const startsWith = (bytes: Buffer, start: Buffer) => bytes.subarray(0, start.length).equals(start);
const textAt = (bytes: Buffer, from: number) => bytes.toString('latin1', from, from + 4);

const LOOKS_LIKE: Record<PictureType, (bytes: Buffer) => boolean> = {
  'image/png': (bytes) => startsWith(bytes, PNG),
  'image/jpeg': (bytes) => startsWith(bytes, JPEG),
  'image/webp': (bytes) => textAt(bytes, 0) === 'RIFF' && textAt(bytes, 8) === 'WEBP',
};

const refused = (message: string) =>
  new ApiError('validation_failed', 'Some of the input is not valid', [
    { path: 'body.data', message },
  ]);

/** The picture's bytes, once they are what the caller says they are. */
export function pictureOf({ contentType, data }: PictureBody) {
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length > PICTURE_MAX_BYTES) {
    throw refused('The picture is too large');
  }
  if (!LOOKS_LIKE[contentType](bytes)) {
    throw refused('The file is not a picture of that type');
  }
  return { contentType, bytes };
}
