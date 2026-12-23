import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { declarationsFor, mediaQueriesFor } from '../../../../test/rules';
import { stubViewport } from '../../../../test/viewport';
import { makerAdditiveTokens } from '../../../../theme';
import { AppShell } from '../AppShell';
import { EXAMPLE_NAV } from '../appShellExampleData';

const { page, wide } = makerAdditiveTokens.shell;
const FRAME = '48px max(clamp(24px, 2.5vw, 48px), (100% - 1128px) / 2) 72px';
const PHONE_ONLY = ['container-type', 'container-name'];

function mainAt(width: number, height: number): HTMLElement {
  stubViewport(width, height);
  renderMaker(
    <AppShell nav={EXAMPLE_NAV} navMode="compact">
      <p>Page body</p>
    </AppShell>,
  );
  return screen.getByRole('main');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the page frame beside the rail', () => {
  it.each([
    [768, 1024],
    [1280, 620],
    [1366, 768],
    [1920, 1080],
  ])('is 48 over, 72 under, and keeps its content in the middle at %i x %i', (width, height) => {
    const main = mainAt(width, height);
    expect(declarationsFor(main).padding).toBe(FRAME);
  });

  it('sets the gap between blocks, and is no container', () => {
    const declared = declarationsFor(mainAt(1366, 768));
    expect(declared['--maker-page-gap']).toBe(`${wide.gap}px`);
    expect(Object.keys(declared).filter((name) => PHONE_ONLY.includes(name))).toEqual([]);
  });
});

describe('the page frame under the phone bar', () => {
  it.each([
    ['upright', 390, 844],
    ['on its side', 844, 390],
  ])('%s: is the page container and sets the gap between blocks', (_name, width, height) => {
    const declared = declarationsFor(mainAt(width, height));
    expect(declared['container-name']).toBe('page');
    expect(declared['--maker-page-gap']).toBe(`${page.phone.gap}px`);
  });

  it('closes up on a short screen', () => {
    expect(mediaQueriesFor(mainAt(844, 390)).some((query) => query.includes('max-height'))).toBe(
      true,
    );
  });
});
