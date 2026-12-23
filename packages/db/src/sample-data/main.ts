import { readFileSync } from 'node:fs';
import { createDb } from '../index.js';
import { runCli } from './cli.js';

process.exitCode = await runCli(process.argv.slice(2), {
  env: process.env,
  out: (line) => {
    process.stdout.write(`${line}\n`);
  },
  now: () => new Date(),
  readFile: (path) => {
    try {
      return readFileSync(path, 'utf8');
    } catch {
      return undefined;
    }
  },
  connect: (url) => {
    const db = createDb(url);
    return { db, close: () => db.$client.end() };
  },
});
