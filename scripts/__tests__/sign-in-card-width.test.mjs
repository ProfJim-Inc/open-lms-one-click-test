import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(
  'deploy/keycloak/themes/open-lms/login/resources/css/open-lms.css',
  'utf8',
);

// PatternFly makes this a grid from 1200px only. Below that the column width had no effect.
test('the sign-in card keeps its column at every window width, not only on wide screens', () => {
  const [, rules] = css.match(/^\.pf-v5-c-login__container \{([^}]*)\}/m);
  assert.match(rules, /^\s*display: grid;$/m);
  assert.match(rules, /^\s*justify-content: center;$/m);
  assert.match(rules, /^\s*grid-template-columns: minmax\(0, 28rem\);$/m);
});
