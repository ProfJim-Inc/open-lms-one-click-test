import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const run = (env) => {
  const config = join(mkdtempSync(join(tmpdir(), 'sw-')), 's3.json');
  const r = spawnSync('sh', ['deploy/docker/seaweedfs-start.sh', '--print-config'], {
    env: { PATH: process.env.PATH, S3_CONFIG_PATH: config, ...env },
    encoding: 'utf8',
  });
  return { ...r, config };
};

test('writes one S3 identity from the keys, readable only by the owner', () => {
  const r = run({ S3_ACCESS_KEY_ID: 'lms', S3_SECRET_ACCESS_KEY: 's3cr3t-Value_9' });
  assert.equal(r.status, 0);
  const cfg = JSON.parse(readFileSync(r.config, 'utf8'));
  assert.deepEqual(cfg.identities[0].credentials, [
    { accessKey: 'lms', secretKey: 's3cr3t-Value_9' },
  ]);
  assert.ok(cfg.identities[0].actions.includes('Write'));
  assert.equal(statSync(r.config).mode & 0o077, 0);
});

test('refuses to start without keys', () => {
  assert.notEqual(run({ S3_ACCESS_KEY_ID: 'lms' }).status, 0);
  assert.notEqual(run({ S3_SECRET_ACCESS_KEY: 'x' }).status, 0);
});

test('refuses keys that would break the JSON', () => {
  for (const bad of ['a"b', 'a\\b', 'secret\n', 'a\tb', 'a\rb', 'a\u0001b']) {
    assert.equal(
      run({ S3_ACCESS_KEY_ID: 'lms', S3_SECRET_ACCESS_KEY: bad }).status,
      1,
      JSON.stringify(bad),
    );
  }
  assert.equal(run({ S3_ACCESS_KEY_ID: 'l\nms', S3_SECRET_ACCESS_KEY: 'ok' }).status, 1);
});
