import { describe, expect, it } from 'vitest';
import { decodeEntities } from '../entities.js';

describe('decodeEntities', () => {
  it('decodes the five predefined entities', () => {
    expect(decodeEntities('&lt;a href=&quot;x&quot;&gt; &apos;q&apos; &amp;')).toBe(
      '<a href="x"> \'q\' &',
    );
  });

  it('decodes decimal and hexadecimal character references', () => {
    expect(decodeEntities('&#65;&#x42;&#X43;&#128512;')).toBe('ABC\u{1F600}');
  });

  it('decodes references written with leading zeros', () => {
    expect(decodeEntities('&#000000065;&#x0000000042;&#00000000000000000067;')).toBe('ABC');
  });

  it('decodes each reference once, so an escaped ampersand stays escaped text', () => {
    expect(decodeEntities('&amp;lt; &amp;#65;')).toBe('&lt; &#65;');
  });

  it.each(['&nbsp;', '&copy;', '&unknown;', '&;', '& amp;', '&amp'])(
    'leaves %s untouched',
    (text) => {
      expect(decodeEntities(text)).toBe(text);
    },
  );

  it.each(['&#0;', '&#x110000;', '&#xD800;', '&#99999999999;', '&#xFFFE;', '&#1;'])(
    'leaves the invalid character reference %s untouched',
    (text) => {
      expect(decodeEntities(text)).toBe(text);
    },
  );

  it('keeps tab, line feed and carriage return references', () => {
    expect(decodeEntities('&#9;&#10;&#13;')).toBe('\t\n\r');
  });
});
