import { type MultipartStore } from './multipart-store.js';
import { type ObjectStore } from './object-store.js';
import { s3Multipart } from './s3-multipart.js';
import { s3Client, s3Store, type S3Settings } from './s3-store.js';

/** Files of any size: small ones whole, large ones in parts. */
export type MediaStore = ObjectStore & MultipartStore;

export const s3MediaStore = (settings: S3Settings): MediaStore => ({
  ...s3Store(settings),
  ...s3Multipart(s3Client(settings), settings.bucket),
});
