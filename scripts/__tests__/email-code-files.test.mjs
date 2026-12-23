import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { formatMessage, readMessages } from './theme-messages.mjs';

const read = (path) => readFileSync(path, 'utf8');
const add = 'deploy/keycloak/email-code/resources/theme-resources';
const messages = readMessages(`${add}/messages/messages_en.properties`);

test('the web page and Keycloak ask for the email with the same words', () => {
  const copy = read('apps/web/app/admin/_entry/copy.ts');
  const web = (key) => copy.match(new RegExp(`^  ${key}: '(.*)',`, 'm'))?.[1].replace('’', "'");
  assert.equal(formatMessage(messages.get('emailCodeAsk')), web('codeEmail'));
  assert.equal(messages.get('emailCodeSend'), web('sendCode'));
});

test('the web app finds the marks it looks for in the page that emails a code', () => {
  const page = read(`${add}/templates/sign-in-email.ftl`);
  const reader = read('apps/web/app/_auth/sign-in-ways.ts');
  for (const mark of ['lms-email-code', 'usePassword']) {
    assert.ok(page.includes(`"${mark}"`), mark);
    assert.ok(reader.includes(mark), mark);
  }
});

test('every message a page or mail uses exists, and none is left over', () => {
  const folder = `${add}/templates`;
  const java = 'deploy/keycloak/email-code/java/openlms/signin';
  const used = [folder, java]
    .flatMap((root) => readdirSync(root, { recursive: true }).map((name) => `${root}/${name}`))
    .filter((path) => /\.(ftl|java)$/.test(path))
    .flatMap((path) => read(path).match(/\bemailCode[A-Z]\w*/g) ?? []);
  const known = [...messages.keys()].filter((key) => key.startsWith('emailCode'));
  // Not a message: the address the page gets from the add-on.
  const wanted = new Set(used.filter((key) => key !== 'emailCodeAddress'));
  assert.deepEqual([...wanted].sort(), known.sort());
});

test('the image builds the add-on where the start script looks for it', () => {
  const image = read('deploy/docker/keycloak.Dockerfile');
  assert.match(
    image,
    /^COPY --from=email-code \/lms-email-code\.jar \/opt\/keycloak\/providers\/$/m,
  );
  assert.match(read('deploy/docker/keycloak-start.sh'), /\/\.\.\/providers\/lms-email-code\.jar/);
});
