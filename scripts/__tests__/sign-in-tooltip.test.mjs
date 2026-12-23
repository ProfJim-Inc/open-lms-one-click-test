import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(
  'deploy/keycloak/themes/open-lms/login/resources/css/open-lms.css',
  'utf8',
);
const tokens = JSON.parse(
  readFileSync('packages/maker-ui/src/theme/tokens/maker-tokens.json', 'utf8'),
);
const TIP = '\\.kc-login-tooltip \\.kc-tooltip-text';
const rulesOf = (selector, from = css) =>
  from.match(new RegExp(`^ *${selector} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';

test("the tip has the look of the product's own tooltips", () => {
  const { fontSize, fontWeight, lineHeight } = tokens.typography.caption;
  const rules = rulesOf(TIP);
  for (const line of [
    `background: ${tokens.teal[700].toLowerCase()};`,
    `color: ${tokens.text.onAction.toLowerCase()};`,
    `border-radius: ${tokens.corner.tooltip}px;`,
    `padding: ${tokens.space.xxs}px ${tokens.space.xs}px;`,
    `font: ${fontWeight} ${fontSize}px/${lineHeight} var(--lms-font);`,
    'box-shadow: none;',
  ]) {
    assert.ok(rules.includes(`  ${line}\n`), line);
  }
});

// Keycloak hangs it to the right of the button, where even hidden it made a phone scroll sideways.
test('on a small window the tip opens inside the card', () => {
  const small = css.match(/@media \(max-width: 767px\) \{([^]*?)\n\}/)?.[1] ?? '';
  const rules = rulesOf(TIP, small);
  assert.match(rules, /right: 0;/);
  assert.match(rules, /left: auto;/);
});

test('the tip shows to a person on a keyboard too, and nobody sees through it', () => {
  const rules = rulesOf('\\.kc-login-tooltip:is\\(:hover, :focus-visible\\) \\.kc-tooltip-text');
  assert.match(rules, /visibility: visible;/);
  assert.match(rules, /opacity: 1;/);
});
