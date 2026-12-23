import { child, type XmlElement } from '../../shared/xml.js';
import { type Scorm2004Edition, type Scorm2004Problems as Problems } from './types.js';

export interface SchemaInfo {
  schema: string | null;
  schemaVersion: string | null;
  edition: Scorm2004Edition | null;
}

const SUPPORTED_SCHEMA = 'adl scorm';
// "CAM 1.3" is what the 2nd edition (and the first release of SCORM 2004) writes.
const EDITIONS: ReadonlyMap<string, Scorm2004Edition> = new Map([
  ['cam 1.3', '2nd'],
  ['2004 2nd edition', '2nd'],
  ['2004 3rd edition', '3rd'],
  ['2004 4th edition', '4th'],
]);
const SCORM_2004_NAMESPACE = /adlcp_v1p3|adlseq_v1p3|adlnav_v1p3|imsss/i;
const UNSUPPORTED_VERSION = 'unsupported-schema-version';

function textOf(parent: XmlElement | undefined, name: string): string | null {
  const element = parent && child(parent, name);
  return element && element.text !== '' ? element.text : null;
}

/** A namespace can be declared on any element, so the whole tree is searched. */
function declaresScorm2004(element: XmlElement): boolean {
  for (const [name, value] of element.attributes) {
    if (name.startsWith('xmlns') && SCORM_2004_NAMESPACE.test(value)) {
      return true;
    }
  }
  return element.children.some(declaresScorm2004);
}

function editionOf(
  root: XmlElement,
  version: string | null,
  problems: Problems,
): Scorm2004Edition | null {
  if (version !== null) {
    const edition = EDITIONS.get(version.trim().replace(/\s+/g, ' ').toLowerCase());
    if (edition === undefined) {
      problems.error(
        UNSUPPORTED_VERSION,
        `This reader supports SCORM 2004 (schemaversion "CAM 1.3", "2004 3rd Edition" or "2004 4th Edition"), and the manifest declares "${version}".`,
      );
    }
    return edition ?? null;
  }
  if (declaresScorm2004(root)) {
    problems.warning(
      'schema-version-missing',
      'The manifest has no schemaversion. It uses SCORM 2004 namespaces, so SCORM 2004 was assumed, and the edition is not known.',
    );
  } else {
    problems.error(
      UNSUPPORTED_VERSION,
      'The manifest has no schemaversion and does not use SCORM 2004 namespaces, so it is not read as SCORM 2004.',
    );
  }
  return null;
}

/** Schema and schemaversion are optional, but when present they must name SCORM 2004. */
export function readSchema(root: XmlElement, problems: Problems): SchemaInfo {
  const metadata = child(root, 'metadata');
  const schema = textOf(metadata, 'schema');
  const schemaVersion = textOf(metadata, 'schemaversion');
  if (schema !== null && schema.toLowerCase() !== SUPPORTED_SCHEMA) {
    problems.error(
      'unsupported-schema',
      `The manifest declares schema "${schema}", and only "ADL SCORM" is supported.`,
    );
    return { schema, schemaVersion, edition: null };
  }
  return { schema, schemaVersion, edition: editionOf(root, schemaVersion, problems) };
}
