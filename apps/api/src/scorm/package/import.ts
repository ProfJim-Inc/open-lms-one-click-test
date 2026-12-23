import { ApiError } from '../../errors.js';
import { type ObjectStore } from '../../storage/object-store.js';
import { DEFAULT_LIMITS, type PackageLimits } from './limits.js';
import { MAX_BYTES_PER_CHARACTER, manifestText, manifestTooLarge } from './manifest-text.js';
import { PackageRefused, refuse } from './problems.js';
import { type StoredFile, storeFiles } from './store-files.js';
import { listZip, type ZipListing } from './zip.js';

/** What every manifest gives: the file the content starts from, or null when it is not in here. */
export interface Launchable {
  launchFile: string | null;
}

/** The file that describes a package of one kind, and how to read it. */
export interface PackageManifest<L extends Launchable> {
  name: string;
  read: (xml: string, limits: PackageLimits) => L;
}

export interface ImportRequest<L extends Launchable> {
  /** The uploaded zip, already on disk and within the upload size limit. */
  zipPath: string;
  manifest: PackageManifest<L>;
  store: ObjectStore;
  /** Where the files go, ending in `/`; see `packagePrefix`. */
  prefix: string;
  limits?: PackageLimits;
  /** Told when files stored before a failure could not be removed again. */
  onLeftover?: (err: unknown) => void;
}

export interface ImportedPackage<L extends Launchable> {
  launch: L;
  files: StoredFile[];
  /** Bytes of all stored files. */
  totalBytes: number;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `<kind>/<organisation>/<course>/<package>/`: one course's packages share a prefix. */
export function packagePrefix(
  kind: 'scorm' | 'cmi5',
  organisationId: string,
  courseId: string,
  packageId: string,
): string {
  for (const id of [organisationId, courseId, packageId]) {
    if (!GUID.test(id)) {
      throw new Error('a package prefix is built from ids only');
    }
  }
  return `${kind}/${organisationId}/${courseId}/${packageId}/`.toLowerCase();
}

async function readManifest<L extends Launchable>(
  { name, read }: PackageManifest<L>,
  listing: ZipListing,
  limits: PackageLimits,
): Promise<L> {
  const file = listing.files.find((candidate) => candidate.name === name);
  if (!file) {
    return refuse('no_manifest', `The package has no ${name} at its top level`);
  }
  // Checked before reading, so a huge manifest is never held in memory.
  if (file.size > limits.maxManifestLength * MAX_BYTES_PER_CHARACTER) {
    manifestTooLarge(name, limits.maxManifestLength);
  }
  const chunks: Buffer[] = [];
  for await (const chunk of listing.open(file)) {
    chunks.push(chunk as Buffer);
  }
  return read(manifestText(Buffer.concat(chunks), name), limits);
}

async function storeOrRemove(
  { store, prefix, onLeftover }: Omit<ImportRequest<Launchable>, 'manifest'>,
  listing: ZipListing,
): Promise<StoredFile[]> {
  try {
    return await storeFiles(listing, store, prefix);
  } catch (err) {
    // The failure that matters is the first one, so a failed clean-up is only reported.
    await store.deletePrefix(prefix).catch((leftover: unknown) => onLeftover?.(leftover));
    const told = err instanceof PackageRefused || err instanceof ApiError;
    throw told ? err : new Error('storing failed', { cause: err });
  }
}

/**
 * Checks an uploaded package and unpacks it into storage. Nothing is stored unless every
 * check on the archive and its manifest passes; if a file turns out damaged or storing fails
 * part way, what was stored is removed again.
 */
export async function importPackage<L extends Launchable>(
  request: ImportRequest<L>,
): Promise<ImportedPackage<L>> {
  const limits = request.limits ?? DEFAULT_LIMITS;
  const listing = await listZip(request.zipPath, limits);
  const launch = await readManifest(request.manifest, listing, limits);
  const { launchFile } = launch;
  if (launchFile !== null && !listing.files.some((file) => file.name === launchFile)) {
    refuse('launch_file_missing', 'The file the content starts from is not in the package');
  }
  const files = await storeOrRemove(request, listing);
  return { launch, files, totalBytes: files.reduce((total, file) => total + file.size, 0) };
}
