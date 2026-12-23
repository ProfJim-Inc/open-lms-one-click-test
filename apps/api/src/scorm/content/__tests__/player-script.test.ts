import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { loadPlayerScript } from '../player-script.js';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'lms-player-'));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const built = (source: string) => writeFile(join(root, 'scorm-player.js'), source);

it('changes its address with the script, and only then', async () => {
  await built('1');
  const before = await loadPlayerScript(root);
  expect((await loadPlayerScript(root)).path).toBe(before.path);
  await built('2');
  expect((await loadPlayerScript(root)).path).not.toBe(before.path);
});

it('does not start without the script', async () => {
  await expect(loadPlayerScript(root)).rejects.toThrow('scorm-player.js');
});

it('has both versions of SCORM in it', async () => {
  const { source } = await loadPlayerScript();
  expect(source).toContain('LMSInitialize');
  expect(source).toContain('API_1484_11');
});

it('stays small enough for a slow connection', async () => {
  const { source } = await loadPlayerScript();
  expect(Buffer.byteLength(source)).toBeLessThan(60_000);
});
