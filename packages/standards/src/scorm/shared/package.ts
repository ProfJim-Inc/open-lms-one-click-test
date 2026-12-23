import { launchableItems, readOrganizations } from './organizations.js';
import {
  type PackageItem,
  type PackageOrganization,
  type PackageResource,
  type ReadManifestOptions,
} from './package-types.js';
import { type PackageProblems } from './problems.js';
import { readResources, type ScormTypeAttribute } from './resources.js';
import { attribute, child, children, parseXml, type XmlElement } from './xml.js';

// Reading blocks the thread, and the worst text of this length takes about a second. A package of
// ten thousand files needs about 640,000 characters.
export const DEFAULT_MAX_LENGTH = 1_000_000;
const DEFAULT_MAX_DEPTH = 64;

/** The parts of a manifest that read the same way in every SCORM version. */
export interface PackageBody<S> {
  identifier: string;
  version: string | null;
  /** The organization to present: the declared default, or the first one when that is unusable. */
  defaultOrganizationId: string;
  organizations: PackageOrganization<S>[];
  resources: PackageResource[];
}

export interface PackageProfile<S> {
  scormType: ScormTypeAttribute;
  /** Reads what this SCORM version adds to an item. */
  settings: (element: XmlElement, identifier: string) => S;
}

/** Parses the text and checks that it is a manifest. Reports the reason when it is not. */
export function parseManifest(
  xml: string,
  options: ReadManifestOptions,
  problems: PackageProblems,
): XmlElement | undefined {
  const parsed = parseXml(xml, {
    maxLength: options.maxLength ?? DEFAULT_MAX_LENGTH,
    maxDepth: options.maxDepth ?? DEFAULT_MAX_DEPTH,
  });
  if (!parsed.ok) {
    problems.error(parsed.code, parsed.message);
    return undefined;
  }
  if (parsed.root.name !== 'manifest') {
    problems.error(
      'not-a-manifest',
      `The root element is "${parsed.root.name}", and a manifest must start with "manifest".`,
    );
    return undefined;
  }
  return parsed.root;
}

function itemIdentifiers<S>(items: readonly PackageItem<S>[]): string[] {
  return items.flatMap((item) => [item.identifier, ...itemIdentifiers(item.children)]);
}

function reportDuplicates(identifiers: readonly string[], problems: PackageProblems): void {
  const seen = new Set<string>();
  const reported = new Set<string>();
  for (const identifier of identifiers) {
    if (seen.has(identifier) && !reported.has(identifier)) {
      reported.add(identifier);
      problems.error(
        'duplicate-identifier',
        `The identifier "${identifier}" is used more than once, and identifiers must be unique within a manifest.`,
        identifier,
      );
    }
    seen.add(identifier);
  }
}

function subManifestIds(root: XmlElement, problems: PackageProblems): Set<string> {
  const nested = children(root, 'manifest');
  if (nested.length > 0) {
    problems.warning(
      'sub-manifest-ignored',
      'The manifest contains sub-manifests, which are not supported and were ignored.',
    );
  }
  return new Set(nested.map((manifest) => attribute(manifest, 'identifier')?.trim() ?? ''));
}

function chooseDefault<S>(
  root: XmlElement,
  organizations: readonly PackageOrganization<S>[],
  problems: PackageProblems,
): PackageOrganization<S> | undefined {
  const [first] = organizations;
  if (first === undefined) {
    problems.error(
      'no-organization',
      'The manifest has no organization, so there is no course to present.',
    );
    return undefined;
  }
  const container = child(root, 'organizations');
  const declared = (container && attribute(container, 'default'))?.trim() ?? '';
  const chosen = organizations.find((organization) => organization.identifier === declared);
  if (chosen !== undefined) {
    return chosen;
  }
  if (declared === '') {
    problems.warning(
      'default-organization-missing',
      `No default organization is declared, so the first one ("${first.identifier}") is used.`,
    );
  } else {
    problems.warning(
      'default-organization-not-found',
      `The default organization "${declared}" does not exist, so the first one ("${first.identifier}") is used.`,
      declared,
    );
  }
  return first;
}

/** Reads resources, organizations and items, and checks identifiers and launchability. */
export function readPackageBody<S>(
  root: XmlElement,
  problems: PackageProblems,
  profile: PackageProfile<S>,
): PackageBody<S> {
  const identifier = attribute(root, 'identifier')?.trim() ?? '';
  if (identifier === '') {
    problems.error('missing-identifier', 'The manifest has no identifier.');
  }
  const resources = readResources(root, problems, profile.scormType);
  const organizations = readOrganizations(root, {
    resources: resources.byId,
    subManifestIds: subManifestIds(root, problems),
    problems,
    settings: profile.settings,
  });
  const defaultOrganization = chooseDefault(root, organizations, problems);
  reportDuplicates(
    [
      identifier,
      ...organizations.flatMap((o) => [o.identifier, ...itemIdentifiers(o.items)]),
      ...resources.list.map((resource) => resource.identifier),
    ].filter((value) => value !== ''),
    problems,
  );
  if (defaultOrganization && launchableItems(defaultOrganization).length === 0) {
    problems.error(
      'no-launchable-item',
      `The organization "${defaultOrganization.identifier}" has no item that can be launched.`,
      defaultOrganization.identifier,
    );
  }
  return {
    identifier,
    version: attribute(root, 'version') ?? null,
    defaultOrganizationId: defaultOrganization?.identifier ?? '',
    organizations,
    resources: resources.list,
  };
}
