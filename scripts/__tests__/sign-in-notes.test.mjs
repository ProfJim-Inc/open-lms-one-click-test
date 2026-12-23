import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(
  'deploy/keycloak/themes/open-lms/login/resources/css/open-lms.css',
  'utf8',
);
const rulesOf = (selector) =>
  [...css.matchAll(/^(\.[^{}@/]*?) \{([^}]*)\}/gm)]
    .filter(([, name]) => name === selector)
    .map(([, , rules]) => rules)
    .join('');

// Keycloak sets the icon from the top of the box, so it sat above the middle of the words.
test('the icon of a note is as tall as the first line, and in the middle of it', () => {
  const icon = rulesOf('.pf-v5-c-alert__icon');
  const [, line] = rulesOf('.pf-v5-c-alert').match(/^\s*--lms-note-line: ([\d.]+)rem;$/m) ?? [];
  // Half a pixel above the 18px icon would be rounded up on one page and down on the next.
  assert.equal(((Number(line) * 16 - 18) / 2) % 1, 0, `${line}rem`);
  assert.match(rulesOf('.pf-v5-c-alert__title'), /^\s*line-height: var\(--lms-note-line\);$/m);
  assert.match(icon, /^\s*height: var\(--lms-note-line\);$/m);
  assert.match(icon, /^\s*align-items: center;$/m);
  assert.match(icon, /^\s*margin-block-start: 0;$/m);
});
