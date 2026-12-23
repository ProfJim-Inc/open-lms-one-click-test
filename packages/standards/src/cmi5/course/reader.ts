import { Problems } from '../../scorm/shared/problems.js';
import { type XmlElement } from '../../scorm/shared/xml.js';
import { isIri } from '../../xapi/formats/iri.js';
import {
  type Cmi5CourseErrorCode,
  type Cmi5CourseWarningCode,
  type Cmi5LangString,
} from './types.js';

const XMLNS = 'xmlns';

/** The state of one read: problems, the namespace in use, and what was seen so far. */
export class CourseReader {
  readonly problems = new Problems<Cmi5CourseErrorCode, Cmi5CourseWarningCode>();
  /** Every block, AU and objective id read, for the uniqueness rule. */
  readonly ids = new Set<string>();
  readonly objectiveReferences: string[] = [];
  private readonly duplicates = new Set<string>();
  private readonly extensions = new Set<string>();

  constructor(
    readonly namespace: string,
    readonly packaged: boolean,
  ) {}

  children(element: XmlElement, name: string): XmlElement[] {
    return element.children.filter(
      (child) => child.namespace === this.namespace && child.name === name,
    );
  }

  child(element: XmlElement, name: string): XmlElement | undefined {
    return this.children(element, name)[0];
  }

  /**
   * Warns once for each extension name from another namespace (13.1.5: the LMS MAY ignore them), and
   * for each element or unqualified attribute of the cmi5 namespace that the schema does not have.
   */
  inspect(
    element: XmlElement,
    knownChildren: readonly string[],
    knownAttributes: readonly string[],
    identifier?: string,
  ): void {
    for (const child of element.children) {
      if (child.namespace !== this.namespace) {
        this.extension(`<${child.name}> in ${child.namespace || 'no namespace'}`, identifier);
      } else if (!knownChildren.includes(child.name)) {
        this.problems.warning(
          'unknown-element',
          `<${child.name}> is not part of a cmi5 course structure and was ignored.`,
          identifier,
        );
      }
    }
    for (const name of element.attributes.keys()) {
      if (name === XMLNS || name.startsWith(`${XMLNS}:`) || knownAttributes.includes(name)) {
        continue;
      }
      if (name.includes(':')) {
        this.extension(`the attribute ${name}`, identifier);
      } else {
        this.problems.warning(
          'unknown-attribute',
          `The attribute "${name}" on <${element.name}> is not part of cmi5 and was ignored.`,
          identifier,
        );
      }
    }
  }

  /** The `id` attribute, trimmed (13.1), or an empty string after reporting why there is none. */
  id(element: XmlElement, attribute = 'id'): string {
    const id = element.attributes.get(attribute)?.trim() ?? '';
    if (id === '') {
      this.problems.error('missing-id', `A <${element.name}> has no ${attribute}.`);
    } else if (!isIri(id)) {
      this.problems.error(
        'invalid-id',
        `The ${attribute} "${id}" of a <${element.name}> is not an IRI.`,
        id,
      );
    }
    return id;
  }

  /** Records an id; blocks, AUs and objectives must be unique within the course structure (13.1.2-13.1.4). */
  claim(id: string): void {
    if (id === '') {
      return;
    }
    if (this.ids.has(id) && !this.duplicates.has(id)) {
      this.duplicates.add(id);
      this.problems.error(
        'duplicate-id',
        `The id "${id}" is used more than once in the course structure.`,
        id,
      );
    }
    this.ids.add(id);
  }

  /** A required `title` or `description`: one or more langstrings (13.1.1). */
  texts(element: XmlElement, name: 'title' | 'description', identifier: string): Cmi5LangString[] {
    const container = this.child(element, name);
    const strings = container === undefined ? [] : this.children(container, 'langstring');
    if (strings.length === 0) {
      this.problems.error(
        name === 'title' ? 'missing-title' : 'missing-description',
        `A <${element.name}> needs a <${name}> with at least one <langstring>.`,
        identifier || undefined,
      );
    }
    if (container !== undefined) {
      this.inspect(container, ['langstring'], [], identifier);
    }
    return strings.map((string) => {
      this.inspect(string, [], ['lang'], identifier);
      const lang = string.attributes.get('lang')?.trim() ?? '';
      return { lang: lang === '' ? null : lang, text: string.text };
    });
  }

  /** The `idref` of each objective an AU or block refers to (13.1.2, 13.1.4). */
  objectiveIds(element: XmlElement, identifier: string): string[] {
    const container = this.child(element, 'objectives');
    if (container === undefined) {
      return [];
    }
    this.inspect(container, ['objective'], [], identifier);
    const references = this.children(container, 'objective').map((objective) => {
      this.inspect(objective, [], ['idref'], identifier);
      return objective.attributes.get('idref')?.trim() ?? '';
    });
    const kept = references.filter((reference) => reference !== '');
    this.objectiveReferences.push(...kept);
    return kept;
  }

  private extension(what: string, identifier: string | undefined): void {
    if (!this.extensions.has(what)) {
      this.extensions.add(what);
      this.problems.warning('extension-ignored', `The extension ${what} was ignored.`, identifier);
    }
  }
}
