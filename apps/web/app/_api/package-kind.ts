/** The packages a course can be made of. The API has an address for each. */
export const PACKAGE_KINDS = ['scorm', 'cmi5'] as const;
export type PackageKind = (typeof PACKAGE_KINDS)[number];

/** The largest zip the API takes. */
export const MAX_PACKAGE_BYTES = 512 * 1024 * 1024;

export const isPackageKind = (kind: unknown): kind is PackageKind =>
  PACKAGE_KINDS.some((known) => known === kind);
