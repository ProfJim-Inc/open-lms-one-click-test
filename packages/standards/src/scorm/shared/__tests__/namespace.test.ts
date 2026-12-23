import { describe, expect, it, vi } from 'vitest';
import { child, parseXml, type XmlElement } from '../xml.js';

const LIMITS = { maxLength: 5_000_000, maxDepth: 50 };

function root(text: string): XmlElement {
  const result = parseXml(text, LIMITS);
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result.root;
}

function namespaceOf(text: string, ...path: string[]): string | undefined {
  let element: XmlElement | undefined = root(text);
  for (const name of path) {
    element = element && child(element, name);
  }
  return element?.namespace;
}

describe('the namespace of an element', () => {
  it('is the one its prefix is bound to, on the element or on an ancestor', () => {
    const text = '<m xmlns:a="urn:a"><a:x><a:y xmlns:b="urn:b"><b:z/></a:y></a:x></m>';
    expect(namespaceOf(text, 'x')).toBe('urn:a');
    expect(namespaceOf(text, 'x', 'y')).toBe('urn:a');
    expect(namespaceOf(text, 'x', 'y', 'z')).toBe('urn:b');
  });

  it('is the default namespace for an element with no prefix', () => {
    const text = '<m xmlns="urn:default"><x><y xmlns="urn:inner"/></x></m>';
    expect(namespaceOf(text)).toBe('urn:default');
    expect(namespaceOf(text, 'x')).toBe('urn:default');
    expect(namespaceOf(text, 'x', 'y')).toBe('urn:inner');
  });

  it('follows the nearest declaration when a prefix is bound again', () => {
    const text = '<m xmlns:a="urn:outer"><a:x xmlns:a="urn:inner"><a:y/></a:x><a:w/></m>';
    expect(namespaceOf(text, 'x')).toBe('urn:inner');
    expect(namespaceOf(text, 'x', 'y')).toBe('urn:inner');
    expect(namespaceOf(text, 'w')).toBe('urn:outer');
  });

  it('is empty when nothing binds the prefix', () => {
    expect(namespaceOf('<m><a:x/><y/></m>', 'x')).toBe('');
    expect(namespaceOf('<m><a:x/><y/></m>', 'y')).toBe('');
  });

  it('does not copy every declaration for every element that adds one', () => {
    const count = 1000;
    const declared = Array.from({ length: count }, (_unused, n) => `xmlns:p${n}="urn:${n}"`);
    const elements = Array.from({ length: count }, (_unused, n) => `<p${n}:x xmlns:q="urn:q"/>`);
    const text = `<m ${declared.join(' ')}>${elements.join('')}</m>`;
    const stored = vi.spyOn(Map.prototype, 'set');
    const read = root(text);
    const calls = stored.mock.calls.length;
    stored.mockRestore();
    expect(read.children.at(-1)?.namespace).toBe('urn:999');
    // A few for each declaration and element. A copy for each element would be a million.
    expect(calls).toBeLessThan(20 * count);
  });
});
