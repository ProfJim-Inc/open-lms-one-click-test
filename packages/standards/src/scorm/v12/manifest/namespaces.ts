import { children, type XmlElement } from '../../shared/xml.js';
import { type Scorm12Problems as Problems } from './types.js';

// The namespaces of the elements and attributes SCORM 1.2 adds to a manifest: the one of its
// schema, and the older one that the example in CAM 2.3.5.1 declares.
export const ADLCP: readonly string[] = [
  'http://www.adlnet.org/xsd/adlcp_rootv1p2',
  'http://www.adlnet.org/xsd/adl_cp_rootv1p1',
];

export interface ItemSource {
  element: XmlElement;
  identifier: string;
  problems: Problems;
}

/**
 * The element of this name that ADL adds to an item. One written without its prefix is in the
 * namespace of the item, and is read when there is no other. One in any other namespace is
 * someone else's: it is ignored, and reported so that an admin sees why it had no effect.
 */
export function adlElement(source: ItemSource, name: string): XmlElement | undefined {
  const named = children(source.element, name);
  const adl = named.filter(({ namespace }) => ADLCP.includes(namespace));
  const unprefixed = named.filter(({ namespace }) => namespace === source.element.namespace);
  const other = named.find((element) => ![...adl, ...unprefixed].includes(element));
  if (other !== undefined) {
    source.problems.warning(
      'element-in-other-namespace',
      `Item "${source.identifier}" has a ${name} element in the namespace "${other.namespace}", which is not ADL's, so it is ignored.`,
      source.identifier,
    );
  }
  return adl[0] ?? unprefixed[0];
}
