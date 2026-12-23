import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { studio } from '../studio';

// As Next gives it: an address with the content's hash in it, which a browser may keep for good.
vi.mock('../studio/room.webp', () => ({ default: { src: '/media/room.0a1b2c.webp' } }));

it('names the picture by its hashed address', () => {
  expect(studio.picture).toBe('/media/room.0a1b2c.webp');
});

// A preload of anything but the file in the style sheet would load the room twice.
it('draws that same file, with its own colours under it until it is there', () => {
  const css = readFileSync(join(__dirname, '../studio/shell.module.css'), 'utf8');
  const drawn = css.match(/url\([^)]*\)[^;]*;/g) ?? [];
  expect(drawn).toHaveLength(2);
  for (const layer of drawn) {
    expect(layer).toContain("url('./room.webp')");
    expect(layer).toMatch(/,\s*var\(--room\);$/);
  }
});
