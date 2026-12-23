import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const theme = 'deploy/keycloak/themes/open-lms/login';
const styles = readFileSync(`${theme}/theme.properties`, 'utf8')
  .match(/^styles=(.*)$/m)[1]
  .split(' ');

const contentHash = (file) => {
  // A Windows checkout may have other line endings, and must give the same hash.
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  return createHash('sha256').update(text).digest('hex').slice(0, 8);
};

for (const name of readdirSync(`${theme}/resources/css`)) {
  test(`a changed ${name} gets a new address, so no browser shows its old copy`, () => {
    const expected = `css/${name}?v=${contentHash(`${theme}/resources/css/${name}`)}`;
    const actual = styles.find((style) => style.split('?')[0] === `css/${name}`);
    assert.equal(actual, expected, `in ${theme}/theme.properties, styles= must have ${expected}`);
  });
}
