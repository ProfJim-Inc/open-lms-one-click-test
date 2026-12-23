import { parseManifest, readPackageBody } from '../../shared/package.js';
import { Problems } from '../../shared/problems.js';
import { readItemSettings } from './item-settings.js';
import { ADLCP } from './namespaces.js';
import { readSchema } from './schema.js';
import {
  type ManifestErrorCode,
  type ManifestResult,
  type ManifestWarningCode,
  type ReadManifestOptions,
} from './types.js';

export { launchableItems } from '../../shared/organizations.js';

/**
 * Reads the text of a SCORM 1.2 `imsmanifest.xml`. Returns the package description, or every
 * problem found when the package cannot be used.
 */
export function readScorm12Manifest(
  xml: string,
  options: ReadManifestOptions = {},
): ManifestResult {
  const problems = new Problems<ManifestErrorCode, ManifestWarningCode>();
  const root = parseManifest(xml, options, problems);
  if (root === undefined) {
    return { ok: false, problems: problems.list };
  }
  const schemaInfo = readSchema(root, problems);
  if (problems.hasErrors) {
    return { ok: false, problems: problems.list };
  }
  // CAM 2.3.5.3 and 2.3.5.4: organizations and resources.
  const body = readPackageBody(root, problems, {
    scormType: { name: 'scormtype', namespaces: ADLCP },
    settings: (element, identifier) => readItemSettings(element, identifier, problems),
  });
  return problems.hasErrors
    ? { ok: false, problems: problems.list }
    : { ok: true, manifest: { ...body, ...schemaInfo }, warnings: problems.list };
}
