import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { URL } from 'node:url';

const architecture = new URL('../architecture/mcp-server.md', import.meta.url);
const read = (url) => readFileSync(url, 'utf8');

for (const client of ['claude', 'chatgpt']) {
  test(`the ${client} guide is reachable and links back to the server contract`, () => {
    const path = `../connect-${client}.md`;
    assert.ok(read(architecture).includes(`](${path})`), path);
    const guide = new URL(path, architecture);
    const links = [...read(guide).matchAll(/\]\(([^)]+)\)/g)].map(
      (match) => new URL(match[1], guide),
    );
    const local = links.filter((url) => url.protocol === 'file:');
    assert.ok(local.some((url) => url.hash === '#connector-setup'));
    for (const link of local) {
      assert.equal(link.pathname, architecture.pathname);
      const headings = [...read(architecture).matchAll(/^## (.+)$/gm)].map(
        (heading) => '#' + heading[1].toLowerCase().replaceAll(' ', '-'),
      );
      assert.ok(headings.includes(link.hash), link.href);
    }
  });

  test(`${client} registration uses the correct public client and exact callback`, () => {
    const source = read(new URL(`../connect-${client}.md`, import.meta.url));
    const example = source.match(/node scripts\/register-mcp-client\.mjs [^\n]+/g);
    assert.equal(example?.length, 1);
    const redirect =
      client === 'claude' ? 'https://claude.ai/api/mcp/auth_callback' : '"$CHATGPT_REDIRECT_URI"';
    assert.equal(
      example[0],
      `node scripts/register-mcp-client.mjs --client lms-${client} --redirect ${redirect}`,
    );
    assert.doesNotMatch(source, /--client-secret|--admin-token|https:\/\/[^\s]+\*/);
  });
}
