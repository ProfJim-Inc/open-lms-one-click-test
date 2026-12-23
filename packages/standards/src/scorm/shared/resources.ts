import { resolvePackageHref } from './href.js';
import { type PackageResource, type ScormType } from './package-types.js';
import { type PackageProblems } from './problems.js';
import { attribute, child, children, type XmlElement } from './xml.js';

export interface ResourceEntry {
  resource: PackageResource;
  /** True when the resource had an href that was refused, so the item is not reported again. */
  hrefRefused: boolean;
  /** True when that href was a web address, which this LMS does not launch. */
  hrefOnWeb: boolean;
}

export interface ReadResources {
  list: PackageResource[];
  byId: ReadonlyMap<string, ResourceEntry>;
}

const XML_BASE = 'xml:base';

/** The attribute that says sco or asset: `scormtype` in SCORM 1.2, `scormType` in 2004. */
export interface ScormTypeAttribute {
  name: string;
  /** The ADL namespaces of the SCORM version, in which the attribute is declared. */
  namespaces: readonly string[];
}

interface Source {
  scormType: ScormTypeAttribute;
  outerBases: readonly string[];
  problems: PackageProblems;
}

function scormTypeOf(element: XmlElement, identifier: string, source: Source): ScormType {
  const { problems, scormType } = source;
  const raw = attribute(element, scormType.name, ...scormType.namespaces)
    ?.trim()
    .toLowerCase();
  if (raw === 'sco' || raw === 'asset') {
    return raw;
  }
  if (raw === undefined || raw === '') {
    problems.warning(
      'scormtype-missing',
      `Resource "${identifier}" has no adlcp:${scormType.name}, so it is treated as an asset.`,
      identifier,
    );
  } else {
    problems.warning(
      'scormtype-invalid',
      `Resource "${identifier}" has adlcp:${scormType.name} "${raw}", which is neither sco nor asset, so it is treated as an asset.`,
      identifier,
    );
  }
  return 'asset';
}

function filesOf(
  element: XmlElement,
  bases: readonly string[],
  identifier: string,
  problems: PackageProblems,
): string[] {
  const files: string[] = [];
  for (const file of children(element, 'file')) {
    const resolved = resolvePackageHref(bases, attribute(file, 'href') ?? '');
    if (resolved.ok) {
      files.push(resolved.href);
    } else {
      problems.warning(
        'unsafe-file-href',
        `A file of resource "${identifier}" was left out because its href is not a path inside the package (${resolved.reason}).`,
        identifier,
      );
    }
  }
  return files;
}

function dependenciesOf(element: XmlElement): string[] {
  return children(element, 'dependency')
    .map((dependency) => attribute(dependency, 'identifierref')?.trim() ?? '')
    .filter((reference) => reference !== '');
}

function hrefOf(
  element: XmlElement,
  bases: readonly string[],
  identifier: string,
  problems: PackageProblems,
): Omit<ResourceEntry, 'resource'> & { href: string | null } {
  const raw = attribute(element, 'href')?.trim() ?? '';
  if (raw === '') {
    return { href: null, hrefRefused: false, hrefOnWeb: false };
  }
  const resolved = resolvePackageHref(bases, raw);
  if (resolved.ok) {
    return { href: resolved.href, hrefRefused: false, hrefOnWeb: false };
  }
  if (resolved.reason === 'web-address') {
    problems.warning(
      'href-on-web',
      `Resource "${identifier}" has an href on the web. This LMS launches only files inside the package, so the resource is not used.`,
      identifier,
    );
    return { href: null, hrefRefused: true, hrefOnWeb: true };
  }
  problems.error(
    'unsafe-href',
    `Resource "${identifier}" has an href that is not a path inside the package (${resolved.reason}).`,
    identifier,
  );
  return { href: null, hrefRefused: true, hrefOnWeb: false };
}

function readResource(element: XmlElement, identifier: string, source: Source): ResourceEntry {
  const { problems } = source;
  const bases = [...source.outerBases, attribute(element, XML_BASE) ?? ''];
  const { href, hrefRefused, hrefOnWeb } = hrefOf(element, bases, identifier, problems);
  const resource: PackageResource = {
    identifier,
    type: attribute(element, 'type') ?? null,
    scormType: scormTypeOf(element, identifier, source),
    href,
    files: filesOf(element, bases, identifier, problems),
    dependencies: dependenciesOf(element),
  };
  return { resource, hrefRefused, hrefOnWeb };
}

function warnAboutMissingDependencies(resources: ReadResources, problems: PackageProblems): void {
  for (const resource of resources.list) {
    for (const reference of resource.dependencies) {
      if (!resources.byId.has(reference)) {
        problems.warning(
          'missing-dependency',
          `Resource "${resource.identifier}" depends on "${reference}", which is not a resource in this manifest.`,
          resource.identifier,
        );
      }
    }
  }
}

/** `xml:base` follows XML Base: manifest, then resources, then resource. */
export function readResources(
  root: XmlElement,
  problems: PackageProblems,
  scormType: ScormTypeAttribute,
): ReadResources {
  const container = child(root, 'resources');
  const outerBases = [
    attribute(root, XML_BASE) ?? '',
    (container && attribute(container, XML_BASE)) ?? '',
  ];
  const source = { scormType, outerBases, problems };
  const list: PackageResource[] = [];
  const byId = new Map<string, ResourceEntry>();
  for (const element of container ? children(container, 'resource') : []) {
    const identifier = attribute(element, 'identifier')?.trim() ?? '';
    if (identifier === '') {
      problems.error('missing-identifier', 'A resource has no identifier.');
      continue;
    }
    const entry = readResource(element, identifier, source);
    list.push(entry.resource);
    if (!byId.has(identifier)) {
      byId.set(identifier, entry);
    }
  }
  const resources = { list, byId };
  warnAboutMissingDependencies(resources, problems);
  return resources;
}
