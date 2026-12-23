import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/** The one script of the player page. */
export interface PlayerScript {
  /** Its address, which changes with the script, so a browser can keep it for ever. */
  path: string;
  source: string;
}

const BUILT = 'scorm-player.js';

/** Where the standards library's build put it. */
const libraryRoot = (): string =>
  dirname(createRequire(import.meta.url).resolve('@open-lms/standards'));

/** Reads the player page's script once, at start. */
export async function loadPlayerScript(root = libraryRoot()): Promise<PlayerScript> {
  const source = await readFile(join(root, BUILT), 'utf8');
  const version = createHash('sha256').update(source).digest('hex').slice(0, 16);
  return { path: `/_lms/${version}/player.js`, source };
}
