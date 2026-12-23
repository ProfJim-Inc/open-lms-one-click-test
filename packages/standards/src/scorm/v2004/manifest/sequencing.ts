import { attribute, type XmlElement } from '../../shared/xml.js';
import { ADLCP, childIn, childrenIn, IMSSS } from './namespaces.js';
import { declaredFeatures } from './sequencing-features.js';
import {
  type Scorm2004Problems as Problems,
  UNENFORCED_FEATURES,
  type UnenforcedFeature,
} from './types.js';

const SEQUENCING = 'sequencing';
// Each reference to a shared definition is read again for the item that makes it, so a small
// manifest could ask for a great deal of work. Past this many elements it is refused.
const MOST_REFERENCED_ELEMENTS = 1_000_000;

interface Definition {
  elements: readonly XmlElement[];
  /** Elements in the definition, at any depth. */
  size: number;
}

function sizeOf(element: XmlElement): number {
  return element.children.reduce((size, inner) => size + sizeOf(inner), 1);
}

/** Two elements are the same kind when both the namespace and the local name agree. */
function kindOf(element: XmlElement): string {
  return `${element.namespace} ${element.name}`;
}

/**
 * Finds the sequencing that applies to an item or organization, and reports what it declares
 * that this LMS does not enforce. Nothing here enforces sequencing.
 */
export class SequencingReader {
  private readonly collection = new Map<string, Definition>();
  private readonly found = new Set<UnenforcedFeature>();
  private referencedElements = 0;

  constructor(
    root: XmlElement,
    private readonly problems: Problems,
  ) {
    const reporter = { problems, identifier: attribute(root, 'identifier')?.trim() ?? '' };
    const container = childIn(reporter, root, IMSSS, 'sequencingCollection');
    for (const entry of container ? childrenIn(reporter, container, IMSSS, SEQUENCING) : []) {
      const id = attribute(entry, 'ID')?.trim() ?? '';
      if (id !== '' && !this.collection.has(id)) {
        this.collection.set(id, { elements: entry.children, size: sizeOf(entry) });
      }
    }
  }

  /** Every unenforced feature seen so far, each once, in a fixed order. */
  get unenforced(): UnenforcedFeature[] {
    return UNENFORCED_FEATURES.filter((code) => this.found.has(code));
  }

  /**
   * The sequencing elements in effect for an item or organization: its own, then those of the
   * `IDRef` definition that it does not replace. Warns about everything declared and not enforced.
   */
  read(owner: XmlElement, identifier: string, what: 'Item' | 'Organization'): XmlElement[] {
    const reporter = { problems: this.problems, identifier };
    const locals = childrenIn(reporter, owner, IMSSS, SEQUENCING);
    const own = locals.flatMap((local) => local.children);
    const referenced = locals.flatMap((local) => this.referenced(local, identifier, what));
    const kinds = new Set(own.map(kindOf));
    const inEffect = [...own, ...referenced.filter((element) => !kinds.has(kindOf(element)))];
    const declared = declaredFeatures(inEffect);
    for (const { code, text } of declared) {
      this.report(
        code,
        `${what} "${identifier}" declares ${text}, which this LMS does not enforce.`,
        identifier,
      );
    }
    const data = childIn(reporter, owner, ADLCP, 'data');
    if (data !== undefined && childrenIn(reporter, data, ADLCP, 'map').length > 0) {
      this.report(
        'shared-data-not-supported',
        `${what} "${identifier}" uses shared data stores (adlcp:data), which this LMS does not provide.`,
        identifier,
      );
    }
    return inEffect;
  }

  private report(code: UnenforcedFeature, message: string, identifier: string): void {
    this.found.add(code);
    this.problems.warning(code, message, identifier);
  }

  private referenced(local: XmlElement, identifier: string, what: string): readonly XmlElement[] {
    const reference = attribute(local, 'IDRef')?.trim() ?? '';
    if (reference === '') {
      return [];
    }
    const definition = this.collection.get(reference);
    if (definition === undefined) {
      this.problems.warning(
        'sequencing-reference-not-found',
        `${what} "${identifier}" refers to the sequencing definition "${reference}", which is not in the sequencing collection.`,
        identifier,
      );
      return [];
    }
    return this.withinLimit(definition) ? definition.elements : [];
  }

  private withinLimit(definition: Definition): boolean {
    const before = this.referencedElements;
    this.referencedElements += definition.size;
    if (before <= MOST_REFERENCED_ELEMENTS && this.referencedElements > MOST_REFERENCED_ELEMENTS) {
      this.problems.error(
        'sequencing-too-large',
        `The items refer to shared sequencing definitions more than ${MOST_REFERENCED_ELEMENTS} elements in all, which is more than this reader follows.`,
      );
    }
    return this.referencedElements <= MOST_REFERENCED_ELEMENTS;
  }
}
