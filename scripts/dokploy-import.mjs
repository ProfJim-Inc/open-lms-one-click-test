// Prints the text to paste into Dokploy under Advanced > Import, made from deploy/one-click.
import { readFileSync } from 'node:fs';

const read = (name) =>
  readFileSync(new URL(`../deploy/one-click/${name}`, import.meta.url), 'utf8');

const template = { compose: read('docker-compose.yml'), config: read('template.toml') };
console.log(Buffer.from(JSON.stringify(template)).toString('base64'));
