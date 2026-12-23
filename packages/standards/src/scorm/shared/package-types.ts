export type ScormType = 'sco' | 'asset';

export interface PackageResource {
  identifier: string;
  type: string | null;
  scormType: ScormType;
  /** Path inside the package with every `xml:base` applied. Null when the resource has no href. */
  href: string | null;
  files: string[];
  /** Identifiers of the resources named by `<dependency>`. */
  dependencies: string[];
}

/** What every item has, whatever the SCORM version. */
export interface PackageItemBase {
  identifier: string;
  title: string;
  isVisible: boolean;
  /** The `identifierref`: the resource this item launches, if any. */
  resourceId: string | null;
  scormType: ScormType | null;
  /** Path inside the package, with the item's parameters applied. Null when nothing launches. */
  launchHref: string | null;
  parameters: string | null;
}

/** An item with the settings `S` its SCORM version adds. */
export type PackageItem<S> = PackageItemBase & S & { children: PackageItem<S>[] };

export interface PackageOrganization<S> {
  identifier: string;
  title: string;
  items: PackageItem<S>[];
}

export interface ReadManifestOptions {
  /** Longest accepted manifest, in characters. Default 1,000,000. */
  maxLength?: number;
  /** Deepest accepted element nesting. Default 64. */
  maxDepth?: number;
}
