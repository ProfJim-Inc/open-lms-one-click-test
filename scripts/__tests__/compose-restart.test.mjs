import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const compose = readFileSync('deploy/compose/docker-compose.yml', 'utf8');
const services = compose.slice(compose.indexOf('\nservices:\n'), compose.indexOf('\nvolumes:\n'));

/** Each service with its restart policy, or undefined when it has none. */
const policies = Object.fromEntries(
  services
    .split(/^ {2}(?=[a-z])/m)
    .slice(1)
    .map((block) => [
      block.slice(0, block.indexOf(':')),
      block.match(/^ {4}restart: '?([a-z-]+)'?$/m)?.[1],
    ]),
);

test('every Compose service comes back after a reboot, and the one-time job does not run again', () => {
  const { 'keycloak-db': job, ...lasting } = policies;
  assert.equal(job, 'no');
  assert.ok(Object.keys(lasting).includes('api') && Object.keys(lasting).includes('proxy'));
  for (const [name, policy] of Object.entries(lasting)) {
    // `always` would also start a service again that was stopped for a restore.
    assert.equal(policy, 'unless-stopped', name);
  }
});
