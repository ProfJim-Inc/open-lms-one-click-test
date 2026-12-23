import { child, type XmlElement } from '../../shared/xml.js';
import { type Scorm12Problems as Problems } from './types.js';

export interface SchemaInfo {
  schema: string | null;
  schemaVersion: string | null;
}

const SUPPORTED_SCHEMA = 'adl scorm';
const SUPPORTED_VERSION = '1.2';
const SCORM_2004_NAMESPACE = /adlcp_v1p3|adlseq|adlnav|imsss/i;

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

function checkVersion(root: XmlElement, version: string | null, problems: Problems): void {
  if (version === SUPPORTED_VERSION) {
    return;
  }
  if (version !== null) {
    problems.error(
      'unsupported-schema-version',
      `This reader supports SCORM ${SUPPORTED_VERSION} only, and the manifest declares schemaversion "${version}".`,
    );
  } else if (declaresScorm2004(root)) {
    problems.error(
      'unsupported-schema-version',
      `This reader supports SCORM ${SUPPORTED_VERSION} only, and the manifest uses SCORM 2004 namespaces.`,
    );
  } else {
    problems.warning(
      'schema-version-missing',
      `The manifest has no schemaversion, so SCORM ${SUPPORTED_VERSION} was assumed.`,
    );
  }
}

/** CAM 2.3.5.2: schema and schemaversion are optional, but when present they must name SCORM 1.2. */
export function readSchema(root: XmlElement, problems: Problems): SchemaInfo {
  const metadata = child(root, 'metadata');
  const schema = textOf(metadata, 'schema');
  const schemaVersion = textOf(metadata, 'schemaversion');
  if (schema !== null && schema.toLowerCase() !== SUPPORTED_SCHEMA) {
    problems.error(
      'unsupported-schema',
      `The manifest declares schema "${schema}", and only "ADL SCORM" is supported.`,
    );
    return { schema, schemaVersion };
  }
  checkVersion(root, schemaVersion, problems);
  return { schema, schemaVersion };
}
