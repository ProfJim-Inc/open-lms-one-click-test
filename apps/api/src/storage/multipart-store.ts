import { type Readable } from 'node:stream';

export interface StoredPart {
  partNumber: number;
  byteSize: number;
  etag: string;
}

export interface OpenUpload {
  key: string;
  uploadId: string;
  startedAt: Date;
}

export interface PartBody {
  body: Readable;
  /** Exact byte count of `body`; a body that turns out longer or shorter is not stored. */
  length: number;
}

/** Large files, sent in parts that may arrive in any order and be sent again. */
export interface MultipartStore {
  start(key: string): Promise<string>;
  putPart(key: string, uploadId: string, partNumber: number, part: PartBody): Promise<void>;
  /** Every part storage holds, in order. Undefined when it no longer knows the upload. */
  parts(key: string, uploadId: string): Promise<StoredPart[] | undefined>;
  /** Joins the parts into the object. False when storage no longer knows the upload. */
  complete(key: string, uploadId: string, parts: readonly StoredPart[]): Promise<boolean>;
  /** Drops an upload and its parts. One that is already gone is no error. */
  abort(key: string, uploadId: string): Promise<void>;
  /** Bytes in an object, or undefined when there is none. */
  sizeOf(key: string): Promise<number | undefined>;
  /** Uploads under `prefix` that were never completed or aborted. */
  openUploads(prefix: string): Promise<OpenUpload[]>;
}
