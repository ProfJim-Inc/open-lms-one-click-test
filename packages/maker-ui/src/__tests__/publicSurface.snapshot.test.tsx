import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as pkg from '../index';
import { createMakerTheme } from '../theme';
import { ICON_NAMES, MakerIcon } from '../icons';

// Pins the package's public surface, so a refactor that moves files must keep every value identical.
// Compared against the committed files directly: Vitest's toMatchFileSnapshot lost its snapshot
// state on the Linux CI runner only. UPDATE_SURFACE=1 rewrites the files after an intended change.
const SNAP = resolve(__dirname, '__snapshots__/publicSurface');
const lf = (text: string) => text.replace(/\r\n/g, '\n');

function matchFile(received: string, name: string): void {
  const file = `${SNAP}/${name}`;
  if (process.env.UPDATE_SURFACE === '1') {
    writeFileSync(file, received);
  }
  expect(lf(received)).toBe(lf(readFileSync(file, 'utf8')));
}

function plain(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, (_key, v: unknown) => (typeof v === 'function' ? '[fn]' : v)),
  );
}

describe('public surface', () => {
  it('exports the same names', () => {
    matchFile(Object.keys(pkg).sort().join('\n'), 'exports.txt');
  });

  it('keeps every base and additive token value', () => {
    const tokens = { makerTokens: pkg.makerTokens, makerAdditiveTokens: pkg.makerAdditiveTokens };
    matchFile(JSON.stringify(tokens, null, 2), 'tokens.json');
  });

  it('builds the same theme', () => {
    matchFile(JSON.stringify(plain(createMakerTheme()), null, 2), 'theme.json');
  });

  it('draws every icon the same', () => {
    const svgs = [...ICON_NAMES]
      .sort()
      .map((name) => renderToStaticMarkup(<MakerIcon name={name} />));
    matchFile(svgs.join('\n'), 'icons.svg.txt');
  });
});
