import { parseManifest, readPackageBody } from '../../shared/package.js';
import { type ReadManifestOptions } from '../../shared/package-types.js';
import { Problems } from '../../shared/problems.js';
import { attribute, child, children, type XmlElement } from '../../shared/xml.js';
import { readItemSettings } from './item-settings.js';
import { ADLCP } from './namespaces.js';
import { readSchema } from './schema.js';
import { SequencingReader } from './sequencing.js';
import {
  type Scorm2004ErrorCode,
  type Scorm2004ManifestResult,
  type Scorm2004WarningCode,
} from './types.js';

export { launchableItems } from '../../shared/organizations.js';

function readOrganizationSequencing(root: XmlElement, sequencing: SequencingReader): void {
  const container = child(root, 'organizations');
  for (const organization of container ? children(container, 'organization') : []) {
    const identifier = attribute(organization, 'identifier')?.trim() ?? '';
    if (identifier !== '') {
      sequencing.read(organization, identifier, 'Organization');
    }
  }
}

/**
 * Reads an `imsmanifest.xml` of a SCORM 2004 package (2nd, 3rd or 4th edition).
 *
 * Problems that stop the package from being launched are errors, and everything else is a
 * warning. Sequencing is not enforced: each kind a package declares is reported as a warning
 * and listed in `unenforcedSequencing`.
 */
export function readScorm2004Manifest(
  xml: string,
  options: ReadManifestOptions = {},
): Scorm2004ManifestResult {
  const problems = new Problems<Scorm2004ErrorCode, Scorm2004WarningCode>();
  const root = parseManifest(xml, options, problems);
  if (root === undefined) {
    return { ok: false, problems: problems.list };
  }
  const schemaInfo = readSchema(root, problems);
  if (problems.hasErrors) {
    return { ok: false, problems: problems.list };
  }
  const sequencing = new SequencingReader(root, problems);
  readOrganizationSequencing(root, sequencing);
  const body = readPackageBody(root, problems, {
    scormType: { name: 'scormType', namespaces: [ADLCP] },
    settings: (element, identifier) =>
      readItemSettings(
        { element, identifier, problems },
        sequencing.read(element, identifier, 'Item'),
      ),
  });
  if (problems.hasErrors) {
    return { ok: false, problems: problems.list };
  }
  return {
    ok: true,
    manifest: { ...body, ...schemaInfo, unenforcedSequencing: sequencing.unenforced },
    warnings: problems.list,
  };
}
