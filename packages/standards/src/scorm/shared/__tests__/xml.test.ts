import { describe, expect, it } from 'vitest';
import { attribute, child, children, parseXml, type XmlElement } from '../xml.js';

const LIMITS = { maxLength: 10_000, maxDepth: 8 };

function rootOf(text: string): XmlElement {
  const result = parseXml(text, LIMITS);
  if (!result.ok) {
    throw new Error(`expected XML to parse: ${result.code} ${result.message}`);
  }
  return result.root;
}

function failureOf(text: string, limits = LIMITS) {
  const result = parseXml(text, limits);
  if (result.ok) {
    throw new Error('expected XML to be refused');
  }
  return result.code;
}

describe('parseXml', () => {
  it('returns the root element with local names, attributes and children in order', () => {
    const root = rootOf(
      '<?xml version="1.0"?><m:manifest xmlns:m="urn:x" identifier="A"><b n="1"/><c/><b n="2"/></m:manifest>',
    );
    expect(root.name).toBe('manifest');
    expect(attribute(root, 'identifier')).toBe('A');
    expect(root.children.map((c) => c.name)).toEqual(['b', 'c', 'b']);
    expect(children(root, 'b').map((b) => attribute(b, 'n'))).toEqual(['1', '2']);
    expect(child(root, 'c')?.name).toBe('c');
    expect(child(root, 'missing')).toBeUndefined();
  });

  it('finds an attribute of a namespace whatever its prefix or case', () => {
    const root = rootOf('<r xmlns:a="urn:a" a:scormtype="sco" xml:base="x/" a:scormType2="y"/>');
    expect(attribute(root, 'scormtype', 'urn:a')).toBe('sco');
    expect(attribute(root, 'SCORMTYPE', 'urn:a')).toBe('sco');
    expect(attribute(root, 'xml:base')).toBe('x/');
    expect(attribute(root, 'href')).toBeUndefined();
  });

  // Namespaces in XML 1.0, section 6.2: an attribute with no prefix is in no namespace.
  it('does not take an attribute of another namespace for one of the same local name', () => {
    const root = rootOf('<r xmlns="urn:r" xmlns:v="urn:v" v:href="theirs" v:scormtype="sco"/>');
    expect(attribute(root, 'href')).toBeUndefined();
    expect(attribute(root, 'scormtype', 'urn:a')).toBeUndefined();
  });

  it('takes the attribute of the namespace asked for, whichever comes first', () => {
    const root = rootOf(
      '<r xmlns:v="urn:v" xmlns:a="urn:a" v:scormtype="sco" a:scormtype="asset"/>',
    );
    expect(attribute(root, 'scormtype', 'urn:a')).toBe('asset');
  });

  it('takes an attribute with no prefix for one that should have had it', () => {
    const root = rootOf('<r xmlns:v="urn:v" v:scormtype="asset" scormtype="sco"/>');
    expect(attribute(root, 'scormtype', 'urn:a')).toBe('sco');
    const both = rootOf('<r xmlns:a="urn:a" scormtype="sco" a:scormtype="asset"/>');
    expect(attribute(both, 'scormtype', 'urn:a')).toBe('asset');
  });

  it('takes an attribute that repeats the namespace of its element', () => {
    const root = rootOf('<a:r xmlns:a="urn:a" xmlns:b="urn:a" b:size="1"/>');
    expect(attribute(root, 'size')).toBe('1');
  });

  it('finds the namespace of a prefix that an ancestor binds, or binds again', () => {
    const root = rootOf(
      '<r xmlns:a="urn:a"><b a:x="1"/><c xmlns:a="urn:v" a:x="2"/><d v:x="3"/></r>',
    );
    const read = root.children.map((element) => attribute(element, 'x', 'urn:a'));
    expect(read).toEqual(['1', undefined, undefined]);
  });

  it('takes a prefix nothing binds for no namespace at all, not for a missing prefix', () => {
    expect(attribute(rootOf('<r v:href="theirs"/>'), 'href')).toBeUndefined();
  });

  it('prefers the exact attribute name over a prefixed one with the same local name', () => {
    const root = rootOf('<r xmlns:a="urn:a" a:href="prefixed" href="plain"/>');
    expect(attribute(root, 'href')).toBe('plain');
  });

  it('does not take a prefix bound to nothing for the namespace of an element without one', () => {
    expect(attribute(rootOf('<r xmlns:v="" v:href="theirs"/>'), 'href')).toBeUndefined();
  });

  it('joins text and CDATA, decoding entities in text and attributes but not in CDATA', () => {
    const root = rootOf('<t a="x&amp;y &#65;">A &lt; B <![CDATA[<raw> &amp;]]> &#x43;</t>');
    expect(root.text).toBe('A < B <raw> &amp; C');
    expect(attribute(root, 'a')).toBe('x&y A');
  });

  it('keeps element text as a string, never a number', () => {
    expect(rootOf('<t>0080</t>').text).toBe('0080');
  });

  it('ignores comments, processing instructions and a byte order mark', () => {
    const root = rootOf('\uFEFF<?xml version="1.0"?><?pi x?><m><!-- note --><a/></m>');
    expect(root.children.map((c) => c.name)).toEqual(['a']);
  });

  it('refuses input longer than the limit before parsing it', () => {
    expect(failureOf(`<m>${'x'.repeat(50)}</m>`, { maxLength: 20, maxDepth: 8 })).toBe('too-large');
  });

  it('accepts input exactly at the size limit', () => {
    const text = '<m>abc</m>';
    expect(parseXml(text, { maxLength: text.length, maxDepth: 8 }).ok).toBe(true);
  });

  it('refuses nesting deeper than the limit', () => {
    expect(failureOf('<a>'.repeat(9) + '</a>'.repeat(9))).toBe('too-deep');
    expect(parseXml('<a>'.repeat(8) + '</a>'.repeat(8), LIMITS).ok).toBe(true);
  });

  it('refuses extreme nesting without overflowing the stack', () => {
    const depth = 50_000;
    const text = '<a>'.repeat(depth) + '</a>'.repeat(depth);
    expect(failureOf(text, { maxLength: text.length, maxDepth: 64 })).toBe('too-deep');
  });

  it.each([
    ['an internal entity', '<!DOCTYPE m [<!ENTITY a "AAAA">]><m>&a;</m>'],
    ['an external entity', '<!DOCTYPE m [<!ENTITY x SYSTEM "file:///etc/passwd">]><m>&x;</m>'],
    ['an external DTD', '<!DOCTYPE m SYSTEM "http://example.invalid/m.dtd"><m/>'],
    ['a lower-case doctype', '<!doctype m><m/>'],
    [
      'a billion laughs bomb',
      '<!DOCTYPE m [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;"><!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;">]><m>&c;</m>',
    ],
  ])('refuses a document type declaration with %s', (_label, text) => {
    expect(failureOf(text)).toBe('doctype-not-allowed');
  });

  it('accepts the text <!DOCTYPE inside CDATA, a comment or a processing instruction', () => {
    expect(rootOf('<m><t><![CDATA[<!DOCTYPE example>]]></t></m>').children[0]?.text).toBe(
      '<!DOCTYPE example>',
    );
    const commented = rootOf('<m><!-- <!DOCTYPE m [<!ENTITY a "b">]> --><a/></m>');
    expect(commented.children.map((c) => c.name)).toEqual(['a']);
    expect(rootOf('<?note <!DOCTYPE x> ?><m/>').name).toBe('m');
  });

  it.each([
    ['after a comment', '<!-- c --><!DOCTYPE m [<!ENTITY a "AAAA">]><m>&a;</m>'],
    ['after a comment that opens CDATA', '<!-- <![CDATA[ --><!DOCTYPE m><m/><!-- ]]> -->'],
    ['after CDATA that opens a comment', '<m><![CDATA[<!--]]></m><!DOCTYPE m><!-- x -->'],
    ['after a processing instruction that opens a comment', '<?p <!-- ?><!DOCTYPE m><m/>'],
    ['inside the root element', '<m><!DOCTYPE m [<!ENTITY a "b">]></m>'],
  ])('still refuses a real document type declaration %s', (_label, text) => {
    expect(failureOf(text)).toBe('doctype-not-allowed');
  });

  // Milliseconds in one pass. A scan to the end for each opening would take far longer than the
  // time limit, so it tells the two apart on any machine.
  it('reads in one pass a flood of unterminated comments, CDATA sections and instructions', () => {
    const flood = `<m>${'<!--'.repeat(100_000)}${'<![CDATA['.repeat(100_000)}${'<?'.repeat(100_000)}`;
    expect(parseXml(flood, { maxLength: flood.length, maxDepth: 8 }).ok).toBe(false);
  }, 30_000);

  it('refuses a declaration hidden between attribute values that look like a comment', () => {
    const text = '<m a="<!--"><!DOCTYPE x [<!ENTITY e "boom">]><b c="-->">&e;</b></m>';
    expect(parseXml(text, LIMITS).ok).toBe(false);
  });

  it.each([
    ['in text', '<m>a&nbsp;b</m>'],
    ['in an attribute', '<m a="&copy;"/>'],
    ['with a long name', '<m>&unknown;</m>'],
  ])('refuses an undeclared named entity %s: without a DTD only five names exist', (_l, text) => {
    expect(failureOf(text)).toBe('invalid-xml');
  });

  it('keeps an escaped or CDATA entity name as text', () => {
    expect(rootOf('<m>&amp;nbsp; <![CDATA[&nbsp; &#0;]]></m>').text).toBe('&nbsp; &nbsp; &#0;');
    expect(rootOf('<m><!-- &nbsp; &#0; --><a/></m>').children).toHaveLength(1);
  });

  it.each(['&#0;', '&#1;', '&#xD800;', '&#xFFFE;', '&#x110000;', '&#99999999999;'])(
    'refuses the character reference %s: it is not an XML character',
    (reference) => {
      expect(failureOf(`<m>${reference}</m>`)).toBe('invalid-xml');
      expect(failureOf(`<m a="${reference}"/>`)).toBe('invalid-xml');
    },
  );

  it('decodes character references written with leading zeros', () => {
    expect(rootOf('<m a="&#0000000000065;">&#000000066;&#x0000000043;</m>').text).toBe('BC');
    expect(attribute(rootOf('<m a="&#0000000000065;"/>'), 'a')).toBe('A');
  });

  it('offers rawText: the text and CDATA exactly as written, with references decoded', () => {
    expect(rootOf('<t>\n  &#32;a <![CDATA[ b ]]> c\n</t>').rawText).toBe('\n   a  b  c\n');
    expect(rootOf('<t/>').rawText).toBe('');
  });

  it('offers exactText: written white space at the ends is dropped, referenced or CDATA white space is kept', () => {
    expect(rootOf('<t>\n  &#32;token&#32;\n</t>').exactText).toBe(' token ');
    expect(rootOf('<t>  <![CDATA[ a ]]>  </t>').exactText).toBe(' a ');
    expect(rootOf('<t>  plain  </t>').exactText).toBe('plain');
    expect(rootOf('<t>  a <![CDATA[b]]> c  </t>').exactText).toBe('a b c');
    expect(rootOf('<t>\n</t>').exactText).toBe('');
    expect(rootOf('<t/>').exactText).toBe('');
    expect(rootOf('<t>&#32;token&#32;</t>').text).toBe('token');
  });

  it.each([
    ['empty input', ''],
    ['plain text', 'not xml at all'],
    ['a mismatched closing tag', '<m><a></m>'],
    ['an unclosed root', '<m><a/>'],
    ['an unquoted attribute', '<m a=1/>'],
    ['a repeated attribute', '<m a="1" a="2"/>'],
    ['a bare ampersand', '<m>a & b</m>'],
    ['two root elements', '<m/><n/>'],
    ['a reserved property name as a tag', '<m><__proto__ x="1"/></m>'],
    ['a reserved property name as an attribute', '<m constructor="y"/>'],
  ])('refuses %s as invalid XML', (_label, text) => {
    expect(failureOf(text)).toBe('invalid-xml');
  });

  it('reports where the XML is broken', () => {
    const result = parseXml('<m>\n<a>\n</m>', LIMITS);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toMatch(/line 3/);
  });

  it('never reports an inherited object property as an attribute', () => {
    const root = rootOf('<m a="1"/>');
    expect(attribute(root, 'toString')).toBeUndefined();
    expect(attribute(root, 'valueOf')).toBeUndefined();
    expect(attribute(root, 'hasOwnProperty')).toBeUndefined();
  });
});
