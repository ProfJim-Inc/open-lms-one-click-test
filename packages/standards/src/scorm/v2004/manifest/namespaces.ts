import { remembered } from '../../shared/remembered.js';
import { type XmlElement } from '../../shared/xml.js';
import { type Scorm2004Problems as Problems } from './types.js';

// The namespaces of the elements SCORM 2004 adds to a manifest. The 2nd, 3rd and 4th editions
// all use these. An element of the same local name in another namespace is someone else's.
export const ADLCP = 'http://www.adlnet.org/xsd/adlcp_v1p3';
export const ADLNAV = 'http://www.adlnet.org/xsd/adlnav_v1p3';
export const ADLSEQ = 'http://www.adlnet.org/xsd/adlseq_v1p3';
export const IMSSS = 'http://www.imsglobal.org/xsd/imsss';

/** Where an element is read, so that one in the wrong namespace can be reported. */
export interface Reporter {
  problems: Problems;
  identifier: string;
}

export function isIn(element: XmlElement, namespace: string, name: string): boolean {
  return element.name === name && element.namespace === namespace;
}

/** The children of an element by name, and then by namespace, in document order. */
const byName = remembered((parent: XmlElement) => {
  const names = new Map<string, Map<string, XmlElement[]>>();
  for (const element of parent.children) {
    const namespaces = names.get(element.name) ?? new Map<string, XmlElement[]>();
    names.set(element.name, namespaces);
    const together = namespaces.get(element.namespace) ?? [];
    namespaces.set(element.namespace, together);
    together.push(element);
  }
  return names;
});

/**
 * The children with this name in this namespace. A child of the same name in another
 * namespace is ignored, and reported once, so an admin sees why it had no effect.
 */
export function childrenIn(
  reporter: Reporter,
  parent: XmlElement,
  namespace: string,
  name: string,
): readonly XmlElement[] {
  const sameName = byName(parent).get(name) ?? new Map<string, XmlElement[]>();
  const [other] = [...sameName].find(([used]) => used !== namespace)?.[1] ?? [];
  if (other !== undefined) {
    reporter.problems.warning(
      'element-in-other-namespace',
      `"${reporter.identifier}" has a ${name} element in the namespace "${other.namespace}", not in "${namespace}", so it is ignored.`,
      reporter.identifier,
    );
  }
  return sameName.get(namespace) ?? [];
}

export function childIn(
  reporter: Reporter,
  parent: XmlElement,
  namespace: string,
  name: string,
): XmlElement | undefined {
  return childrenIn(reporter, parent, namespace, name)[0];
}
