import { scorm } from '@open-lms/standards';

const MIB = 1024 * 1024;

/** How much of a package the server takes in. Every limit is checked on what is really read. */
export interface PackageLimits {
  /** Bytes of the uploaded zip. */
  maxUploadBytes: number;
  /** Files, and also folders. */
  maxFiles: number;
  /** Bytes of all files together, unpacked. */
  maxUnpackedBytes: number;
  /** Bytes of one file, unpacked. */
  maxFileBytes: number;
  /** Unpacked to packed bytes of one file, for files over `ratioCheckFrom` bytes. */
  maxRatio: number;
  ratioCheckFrom: number;
  /** Bytes of a file name, and how many folders deep it may sit. */
  maxNameBytes: number;
  maxNameSegments: number;
  /** Characters of the manifest, as its reader counts them. */
  maxManifestLength: number;
}

export const DEFAULT_LIMITS: PackageLimits = {
  maxUploadBytes: 512 * MIB,
  maxFiles: 10_000,
  maxUnpackedBytes: 2048 * MIB,
  maxFileBytes: 512 * MIB,
  maxRatio: 200,
  ratioCheckFrom: MIB,
  // A storage key is at most 1024 bytes, and the package prefix takes about 130 of them.
  maxNameBytes: 800,
  maxNameSegments: 32,
  maxManifestLength: scorm.DEFAULT_MAX_MANIFEST_LENGTH,
};
