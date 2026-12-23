import { describe, expect, it } from 'vitest';
import { escapeHtml, oneLine, webUrl } from '../escape.js';

describe('escapeHtml', () => {
  it.each([
    ['<script>alert(1)</script>', '&lt;script&gt;alert(1)&lt;/script&gt;'],
    ['Tom & "Jerry"', 'Tom &amp; &quot;Jerry&quot;'],
    ["O'Neil", 'O&#39;Neil'],
    ['&amp;', '&amp;amp;'],
    ['plain', 'plain'],
  ])('turns %s into %s', (given, escaped) => {
    expect(escapeHtml(given)).toBe(escaped);
  });
});

describe('oneLine', () => {
  it.each([
    ['Acme\r\nBcc: someone@example.com', 'Acme Bcc: someone@example.com'],
    ['Acme\u2028School', 'Acme School'],
    ['  Acme\tSchool\u0000 ', 'Acme School'],
    ['Acme School', 'Acme School'],
  ])('keeps %j on one line', (given, line) => {
    expect(oneLine(given)).toBe(line);
  });
});

describe('webUrl', () => {
  it.each(['https://lms.test/logo.png', 'http://localhost:3000/logo.svg'])('takes %s', (url) => {
    expect(webUrl(url)).toBe(url);
  });

  it.each([
    undefined,
    '',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    '/logo.png',
    'cid:logo',
  ])('takes %s for no address', (url) => {
    expect(webUrl(url)).toBeUndefined();
  });
});
