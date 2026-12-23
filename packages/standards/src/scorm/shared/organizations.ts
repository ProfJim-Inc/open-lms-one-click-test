import { withParameters } from './href.js';
import {
  type PackageItem,
  type PackageItemBase,
  type PackageOrganization,
} from './package-types.js';
import { type PackageProblems } from './problems.js';
import { type ResourceEntry } from './resources.js';
import { attribute, child, children, type XmlElement } from './xml.js';

export interface ItemContext<S> {
  resources: ReadonlyMap<string, ResourceEntry>;
  subManifestIds: ReadonlySet<string>;
  problems: PackageProblems;
  /** Reads what this SCORM version adds to an item. */
  settings: (element: XmlElement, identifier: string) => S;
}

type AnyContext = Omit<ItemContext<unknown>, 'settings'>;
type Launch = Pick<PackageItemBase, 'resourceId' | 'scormType' | 'launchHref'>;

const NOTHING_TO_LAUNCH: Launch = { resourceId: null, scormType: null, launchHref: null };
// Built from code points so the pattern itself holds no control characters.
const CONTROL_CHARACTER = new RegExp(`[${String.fromCharCode(0)}-${String.fromCharCode(31)}\\x7f]`);
const HIDDEN = new Set(['false', '0']);

function titleOf(
  element: XmlElement,
  what: string,
  problems: PackageProblems,
  identifier: string,
): string {
  const title = child(element, 'title')?.text.replace(/\s+/g, ' ') ?? '';
  if (title === '') {
    problems.warning('missing-title', `${what} "${identifier}" has no title.`, identifier);
  }
  return title;
}

function parametersOf(
  element: XmlElement,
  identifier: string,
  problems: PackageProblems,
): string | null {
  const raw = attribute(element, 'parameters')?.trim() ?? '';
  if (raw === '') {
    return null;
  }
  if (CONTROL_CHARACTER.test(raw)) {
    problems.warning(
      'invalid-parameters',
      `Item "${identifier}" has parameters that contain a control character, so they are ignored.`,
      identifier,
    );
    return null;
  }
  return raw;
}

function unresolved(reference: string, identifier: string, context: AnyContext): Launch {
  if (context.subManifestIds.has(reference)) {
    context.problems.error(
      'sub-manifest-unsupported',
      `Item "${identifier}" points at the sub-manifest "${reference}", and sub-manifests are not supported.`,
      identifier,
    );
  } else {
    context.problems.error(
      'missing-resource',
      `Item "${identifier}" points at "${reference}", which is not a resource in this manifest.`,
      identifier,
    );
  }
  return NOTHING_TO_LAUNCH;
}

function launchOf(
  element: XmlElement,
  identifier: string,
  parameters: string | null,
  context: AnyContext,
): Launch {
  const reference = attribute(element, 'identifierref')?.trim() ?? '';
  if (reference === '') {
    return NOTHING_TO_LAUNCH;
  }
  const entry = context.resources.get(reference);
  if (entry === undefined) {
    return unresolved(reference, identifier, context);
  }
  const { href, scormType } = entry.resource;
  if (entry.hrefOnWeb) {
    context.problems.warning(
      'launch-on-web',
      `Item "${identifier}" launches resource "${reference}" from the web, which this LMS does not do, so the item cannot be launched.`,
      identifier,
    );
  }
  if (href === null && !entry.hrefRefused) {
    context.problems.warning(
      'resource-without-href',
      `Item "${identifier}" points at resource "${reference}", which has no href, so the item cannot be launched.`,
      identifier,
    );
  }
  return {
    resourceId: reference,
    scormType,
    launchHref: href === null ? null : withParameters(href, parameters),
  };
}

function readItems<S>(parent: XmlElement, context: ItemContext<S>): PackageItem<S>[] {
  const items: PackageItem<S>[] = [];
  for (const element of children(parent, 'item')) {
    const identifier = attribute(element, 'identifier')?.trim() ?? '';
    if (identifier === '') {
      context.problems.error('missing-identifier', 'An item has no identifier.');
      continue;
    }
    const parameters = parametersOf(element, identifier, context.problems);
    items.push({
      identifier,
      title: titleOf(element, 'Item', context.problems, identifier),
      isVisible: !HIDDEN.has(attribute(element, 'isvisible')?.trim().toLowerCase() ?? ''),
      ...launchOf(element, identifier, parameters, context),
      parameters,
      ...context.settings(element, identifier),
      children: readItems(element, context),
    });
  }
  return items;
}

/** Organizations, and their items in document order. */
export function readOrganizations<S>(
  root: XmlElement,
  context: ItemContext<S>,
): PackageOrganization<S>[] {
  const container = child(root, 'organizations');
  const organizations: PackageOrganization<S>[] = [];
  for (const element of container ? children(container, 'organization') : []) {
    const identifier = attribute(element, 'identifier')?.trim() ?? '';
    if (identifier === '') {
      context.problems.error('missing-identifier', 'An organization has no identifier.');
      continue;
    }
    organizations.push({
      identifier,
      title: titleOf(element, 'Organization', context.problems, identifier),
      items: readItems(element, context),
    });
  }
  return organizations;
}

export function launchableItems<S>(organization: PackageOrganization<S>): PackageItem<S>[] {
  const found: PackageItem<S>[] = [];
  const visit = (items: readonly PackageItem<S>[]): void => {
    for (const item of items) {
      if (item.launchHref !== null) {
        found.push(item);
      }
      visit(item.children);
    }
  };
  visit(organization.items);
  return found;
}
