import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(
  'deploy/keycloak/themes/open-lms/login/resources/css/open-lms.css',
  'utf8',
);

// A browser centers the text of a <button> by itself, but not of a link that looks like one.
// Links to a school's sign-in are tertiary: Keycloak lays out their icon and name.
test('a link that looks like a button, such as "Back to sign in", has its text in the middle', () => {
  const [, rules] = css.match(/^a\.pf-v5-c-button\.pf-m-secondary \{([^}]*)\}/m) ?? [];
  assert.ok(rules, 'no rule for links that look like buttons');
  assert.match(rules, /^\s*display: flex;$/m);
  assert.match(rules, /^\s*align-items: center;$/m);
  assert.match(rules, /^\s*justify-content: center;$/m);
});

// Keycloak prints it as plain text under the message of its last page and of its error pages.
test('the way back to the web app looks like the main button', () => {
  const link = '.instruction ~ p:not(.instruction) > a';
  const shared = (state) => `.pf-v5-c-button.pf-m-primary${state},\n${link}${state} {`;
  for (const state of ['', ':hover', ':active']) {
    assert.ok(css.includes(shared(state)), `no main button look for the link${state}`);
  }
});
