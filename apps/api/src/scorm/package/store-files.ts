import { type ObjectStore } from '../../storage/object-store.js';
import { contentTypeOf } from './content-types.js';
import { type PackageFile, type ZipListing } from './zip.js';

/** A file as stored: what the content server needs to serve it without asking storage first. */
export interface StoredFile {
  name: string;
  size: number;
  contentType: string;
}

const AT_ONCE = 4;

/**
 * Unpacks every file into storage under `prefix`, a few at a time. After the first failure no
 * new file is started, and the call settles only once every copy has stopped, so a caller that
 * then removes the prefix leaves nothing behind.
 */
export async function storeFiles(
  listing: ZipListing,
  store: ObjectStore,
  prefix: string,
): Promise<StoredFile[]> {
  const queue = [...listing.files];
  const stored: StoredFile[] = [];
  let failed = false;
  const storeOne = async (file: PackageFile): Promise<void> => {
    const { name, size } = file;
    const contentType = contentTypeOf(name);
    const body = listing.open(file);
    try {
      await store.put(`${prefix}${name}`, body, { length: size, contentType });
    } catch (err) {
      failed = true;
      throw err;
    } finally {
      body.destroy();
    }
    stored.push({ name, size, contentType });
  };
  const worker = async (): Promise<void> => {
    for (let file = queue.shift(); file && !failed; file = queue.shift()) {
      await storeOne(file);
    }
  };
  const results = await Promise.allSettled(Array.from({ length: AT_ONCE }, worker));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) {
    throw failure.reason;
  }
  return stored.sort((a, b) => (a.name < b.name ? -1 : 1));
}
