import { parseEnv } from 'node:util';
import { type Database } from '../sign-in.js';
import { dayOf, parseCommand, sampleOptions, type Command } from './command.js';
import { type SampleOptions } from './context.js';
import { SAMPLE_ORGANISATION_ID } from './ids.js';
import { checkOptions, loadSampleData, type LoadResult } from './load.js';
import { DOOR_PEOPLE, emailOf } from './people.js';
import { reasonOf } from './reason.js';
import { removeSampleData, type RemoveResult } from './remove.js';

export interface CliDeps {
  env: Record<string, string | undefined>;
  out: (line: string) => void;
  /** The clock. Read here and nowhere else, and only when `--today` is not given. */
  now: () => Date;
  /** The text of a file, or nothing when it is not there. */
  readFile: (path: string) => string | undefined;
  connect: (url: string) => { db: Database; close: () => Promise<void> };
}

export const ALLOW_SETTING = 'ALLOW_SAMPLE_DATA';
const OK = 0;
const FAILED = 1;
const USAGE = 2;

const USAGE_TEXT = [
  'Usage: load [--people=N] [--today=YYYY-MM-DD]   write the sample organisation',
  '       remove [--force]                          delete it and everything in it',
  '       --address-from=PATH with either: take DATABASE_URL, and nothing else, from that file',
].join('\n');

const REFUSED = [
  `Nothing was written. Loading sample data needs ${ALLOW_SETTING}=true in the environment of this`,
  'command. Set it for this one run, on an install nobody relies on.',
].join('\n');

// Only a plain address is described: where the database is, never the user name or the password.
// In any other, a password that was not encoded can sit where a host or a name is expected.
const PLAIN =
  /^postgres(?:ql)?:\/\/(?:[^@/?#]*@)?([A-Za-z0-9.-]+|\[[0-9A-Fa-f:]+\])(?::(\d+))?\/([\w.-]+)(?:\?[^@]*)?$/;

function describeTarget(url: string): string {
  const [, host, port, database] = PLAIN.exec(url) ?? [];
  if (!host) {
    return 'the database in DATABASE_URL';
  }
  return `database "${database}" on ${host}${port ? `:${port}` : ''}`;
}

function sayLoaded(result: LoadResult, out: CliDeps['out']): void {
  if (!result.loaded) {
    out(`The sample organisation is already there, with ${result.people} people.`);
    out('Nothing was changed. To load it again, remove it first.');
    return;
  }
  const counts = Object.entries(result.counts).map(([name, rows]) => `${rows} ${name}`);
  out(`Loaded organisation ${SAMPLE_ORGANISATION_ID}: ${counts.join(', ')}.`);
  out('To sign in as one of these, give them an account with this email, marked as verified:');
  for (const [index, access] of DOOR_PEOPLE.entries()) {
    out(`  ${emailOf(index).padEnd(28)} ${access}`);
  }
}

function sayRemoved(result: RemoveResult, out: CliDeps['out']): number {
  if (result.removed) {
    out(`Removed the sample organisation: ${result.people} people and everything of theirs.`);
    return OK;
  }
  if (result.reason === 'not-loaded') {
    out('There is no sample organisation here. Nothing was changed.');
    return OK;
  }
  const added = Object.entries(result.added).map(([table, rows]) => `${rows} in ${table}`);
  out(`Not removed. The sample organisation holds rows the sample data did not write:`);
  out(`  ${added.join(', ')}.`);
  out('Removing it deletes those too. To do that, run remove again with --force.');
  return FAILED;
}

// The file gives the address only: a setting in it never allows a load.
function databaseUrl({ addressFrom }: Command, deps: CliDeps): string | undefined {
  const own = deps.env.DATABASE_URL;
  if (own || !addressFrom) {
    return own;
  }
  return parseEnv(deps.readFile(addressFrom) ?? '').DATABASE_URL;
}

async function run(
  command: Command,
  options: SampleOptions | undefined,
  url: string,
  deps: CliDeps,
): Promise<number> {
  const { db, close } = deps.connect(url);
  try {
    if (command.name === 'remove' || !options) {
      const force = command.name === 'remove' && command.force;
      return sayRemoved(await removeSampleData(db, { force }), deps.out);
    }
    const day = dayOf(options.today);
    deps.out(`Writing ${options.people} sample people to ${describeTarget(url)}, as of ${day}.`);
    sayLoaded(await loadSampleData(db, options), deps.out);
    return OK;
  } finally {
    // Committed or rolled back by now: a connection that will not close changes nothing.
    await close().catch(() => undefined);
  }
}

// Read before anything is opened, so a refused option never reaches the database.
function optionsOf(command: Command, deps: CliDeps): SampleOptions | undefined {
  if (command.name !== 'load') {
    return undefined;
  }
  const options = sampleOptions(command, deps.now);
  checkOptions(options);
  return options;
}

/** The `load` and `remove` commands. Returns the exit status; everything it says goes to `out`. */
export async function runCli(args: readonly string[], deps: CliDeps): Promise<number> {
  const command = parseCommand(args);
  if (!command) {
    deps.out(USAGE_TEXT);
    return USAGE;
  }
  // Checked before anything is opened: without the setting, load does not even connect.
  if (command.name === 'load' && deps.env[ALLOW_SETTING] !== 'true') {
    deps.out(REFUSED);
    return FAILED;
  }
  try {
    const options = optionsOf(command, deps);
    const url = databaseUrl(command, deps);
    if (!url) {
      deps.out('DATABASE_URL is not set.');
      return FAILED;
    }
    return await run(command, options, url, deps);
  } catch (err) {
    deps.out(`Nothing was changed: ${reasonOf(err)}.`);
    return FAILED;
  }
}
