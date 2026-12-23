import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { badReference, decodeEntities } from './entities.js';
import { scanMarkup } from './markup.js';
import { attributeNamespacesOf, namespaceOf, prefixOf, type Scope, scopeOf } from './namespace.js';
import { CDATA_KEY, type RawNode, type TextPart, exactText, joined, textPart } from './text.js';

export interface XmlElement {
  /** Local name: any namespace prefix is removed. */
  readonly name: string;
  /** The namespace the element's prefix is bound to, or an empty string when there is none. */
  readonly namespace: string;
  /** Values by attribute name as written, with any prefix. */
  readonly attributes: ReadonlyMap<string, string>;
  /** The namespace of each attribute whose prefix is bound, by its name as written. */
  readonly attributeNamespaces: ReadonlyMap<string, string>;
  readonly children: readonly XmlElement[];
  /** Direct text and CDATA of this element, joined and trimmed. */
  readonly text: string;
  /**
   * The same text for values whose white space may matter: white space typed at either end is
   * dropped as indentation, white space from a character reference or CDATA is kept.
   */
  readonly exactText: string;
  /** The same text with nothing removed, for a value whose schema keeps all white space. */
  readonly rawText: string;
}

export interface XmlLimits {
  /** Longest accepted input, in characters. */
  maxLength: number;
  /** Deepest accepted element nesting. */
  maxDepth: number;
}

export type XmlFailureCode = 'too-large' | 'too-deep' | 'doctype-not-allowed' | 'invalid-xml';

export type XmlParseResult =
  { ok: true; root: XmlElement } | { ok: false; code: XmlFailureCode; message: string };

const ATTRIBUTES_KEY = ':@';
const BYTE_ORDER_MARK = '\uFEFF';
const INVALID_XML = 'invalid-xml';

function failure(code: XmlFailureCode, message: string): XmlParseResult {
  return { ok: false, code, message };
}

function localName(name: string): string {
  return name.slice(name.lastIndexOf(':') + 1);
}

function toAttributes(raw: unknown): ReadonlyMap<string, string> {
  const attributes = new Map<string, string>();
  for (const [name, value] of Object.entries((raw ?? {}) as Record<string, unknown>)) {
    const written = String(value);
    // The parser lets "<" through here, which would let an attribute hide markup from scanMarkup.
    if (written.includes('<') || name.includes('<')) {
      throw new Error(`The attribute "${name}" contains "<", which XML does not allow.`);
    }
    attributes.set(name, decodeEntities(written));
  }
  return attributes;
}

class TooDeep extends Error {}

function toElement(node: RawNode, tag: string, depthLeft: number, outer?: Scope): XmlElement {
  if (depthLeft <= 0) {
    throw new TooDeep();
  }
  const attributes = toAttributes(node[ATTRIBUTES_KEY]);
  const scope = scopeOf(attributes, outer);
  const children: XmlElement[] = [];
  const parts: TextPart[] = [];
  for (const childNode of node[tag] as RawNode[]) {
    const part = textPart(childNode);
    if (part !== undefined) {
      parts.push(part);
      continue;
    }
    const childTag = Object.keys(childNode).find((key) => key !== ATTRIBUTES_KEY);
    if (childTag !== undefined) {
      children.push(toElement(childNode, childTag, depthLeft - 1, scope));
    }
  }
  return {
    name: localName(tag),
    namespace: namespaceOf(prefixOf(tag), scope) ?? '',
    attributes,
    attributeNamespaces: attributeNamespacesOf(attributes, scope),
    children,
    text: joined(parts).trim(),
    exactText: exactText(parts),
    rawText: joined(parts),
  };
}

function parseTree(text: string, maxDepth: number): RawNode[] {
  const parser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: '',
    cdataPropName: CDATA_KEY,
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: false,
    processEntities: false,
    ignoreDeclaration: true,
    ignorePiTags: true,
    // A backstop that bounds the recursion in toElement; the exact limit is enforced there.
    maxNestedTags: maxDepth + 1,
  });
  return parser.parse(text) as RawNode[];
}

function singleRoot(nodes: RawNode[], maxDepth: number): XmlParseResult {
  const elements = nodes.filter((node) => textPart(node) === undefined);
  if (elements.length !== 1) {
    return failure(INVALID_XML, 'The document must have exactly one root element.');
  }
  const [node] = elements as [RawNode];
  const tag = Object.keys(node).find((key) => key !== ATTRIBUTES_KEY);
  if (tag === undefined) {
    return failure(INVALID_XML, 'The document has no root element.');
  }
  return { ok: true, root: toElement(node, tag, maxDepth) };
}

function wellFormed(text: string, markup: string): XmlParseResult | undefined {
  const validity = XMLValidator.validate(text);
  if (validity !== true) {
    const { msg, line, col } = validity.err;
    return failure(INVALID_XML, `${msg} (line ${line}, column ${col})`);
  }
  const reference = badReference(markup);
  return reference === undefined
    ? undefined
    : failure(INVALID_XML, `"${reference.slice(0, 40)}" is not a reference XML allows here.`);
}

/**
 * Parses XML without ever resolving or expanding an entity: a document type declaration is
 * refused outright, and the parser itself is told to leave entities alone.
 */
export function parseXml(input: string, limits: XmlLimits): XmlParseResult {
  if (input.length > limits.maxLength) {
    return failure('too-large', `The document is longer than ${limits.maxLength} characters.`);
  }
  const text = input.startsWith(BYTE_ORDER_MARK) ? input.slice(1) : input;
  const scan = scanMarkup(text);
  if (scan.doctype) {
    return failure('doctype-not-allowed', 'A document type declaration (DOCTYPE) is not accepted.');
  }
  const malformed = wellFormed(text, scan.markup);
  if (malformed !== undefined) {
    return malformed;
  }
  try {
    return singleRoot(parseTree(text, limits.maxDepth), limits.maxDepth);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return error instanceof TooDeep || /nested/i.test(message)
      ? failure('too-deep', `Elements are nested deeper than ${limits.maxDepth} levels.`)
      : failure(INVALID_XML, message);
  }
}

/**
 * True for an attribute the element itself defines: one with no prefix, or one that repeats the
 * namespace of the element. Any other prefix makes it an extension (Namespaces in XML 1.0, 6.2).
 */
export function isOwnAttribute(element: XmlElement, name: string): boolean {
  return (
    !name.includes(':') ||
    (element.namespace !== '' && element.attributeNamespaces.get(name) === element.namespace)
  );
}

function find(
  element: XmlElement,
  name: string,
  belongs: (written: string) => boolean,
): string | undefined {
  const wanted = name.toLowerCase();
  for (const [written, value] of element.attributes) {
    if (localName(written).toLowerCase() === wanted && belongs(written)) {
      return value;
    }
  }
  return undefined;
}

/**
 * Reads an attribute of the element's own by local name, in any letter case, or an `xml:` one by
 * its full name. With namespaces, the attribute of one of those comes first, whatever its
 * prefix, and one written without the prefix it should have is read when there is none.
 * An attribute of any other namespace is someone else's and is never read.
 */
export function attribute(
  element: XmlElement,
  name: string,
  ...namespaces: readonly string[]
): string | undefined {
  if (element.attributes.size === 0) {
    return undefined;
  }
  const qualified = find(element, name, (written) =>
    namespaces.includes(element.attributeNamespaces.get(written) ?? ''),
  );
  return (
    qualified ??
    element.attributes.get(name) ??
    find(element, name, (written) => isOwnAttribute(element, written))
  );
}

export function children(element: XmlElement, name: string): XmlElement[] {
  return element.children.filter((candidate) => candidate.name === name);
}

export function child(element: XmlElement, name: string): XmlElement | undefined {
  return element.children.find((candidate) => candidate.name === name);
}
