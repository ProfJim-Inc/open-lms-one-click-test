// Fails when an installed production dependency has a licence outside the allow-list.
// The project is AGPL-3.0, so every dependency must be AGPL-compatible.
import { execSync } from 'node:child_process';
import { ALLOWED_LICENSES } from './allowed-licenses.mjs';
import { spdxAllowed } from './spdx.mjs';

// Named exceptions, each with a reason.
const EXCEPTIONS = new Set([
  // MIT-0: the MIT licence without its attribution clause, so it asks for less than MIT does.
  'nodemailer',
]);

const out = JSON.parse(execSync('pnpm licenses list --prod --json', { encoding: 'utf8' }));
const allowed = (licence) => spdxAllowed(licence, ALLOWED_LICENSES);

const bad = Object.entries(out)
  .map(([licence, pkgs]) => [licence, pkgs.filter((p) => !EXCEPTIONS.has(p.name))])
  .filter(([licence, pkgs]) => pkgs.length > 0 && !allowed(licence));
for (const [licence, pkgs] of bad) {
  console.error(`${licence}: ${pkgs.map((p) => p.name).join(', ')}`);
}
process.exit(bad.length ? 1 : 0);
