import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { makerTokens } from '../../../../theme';
import { AppShell } from '../AppShell';
import { EXAMPLE_NAV } from '../appShellExampleData';

// jsdom has no pointer, so a hover rule counts as reaching an element when its selector matches
// the element once `:hover` is taken out.
function hoverBackgrounds(element: Element): string[] {
  return [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .filter((rule) => rule.selectorText.includes(':hover'))
    .filter((rule) => element.matches(rule.selectorText.replaceAll(':hover', '')))
    .map((rule) => rule.style.background || rule.style.backgroundColor);
}

function renderRail(): { link: HTMLElement; tile: HTMLElement } {
  renderMaker(
    <AppShell nav={EXAMPLE_NAV} navMode="rail" activeKey="sessions">
      <p>Body</p>
    </AppShell>,
  );
  const link = screen.getByRole('link', { name: 'People' });
  return { link, tile: link.querySelector('svg')?.parentElement as HTMLElement };
}

describe('AppShell rail hover', () => {
  it('brightens the icon tile of the item under the pointer', () => {
    const { tile } = renderRail();
    expect(hoverBackgrounds(tile)).toContain(makerTokens.rail.tileHover);
  });

  it('leaves the item itself clear, so only the tile lights up', () => {
    const { link } = renderRail();
    expect(hoverBackgrounds(link).at(-1)).toBe('transparent');
  });

  it('keeps the plate of a section that holds the current page', () => {
    const page = { key: 'audit', label: 'Audit log', href: '#audit', icon: null };
    const section = { key: 'settings', label: 'Settings', icon: null, items: [page] };
    renderMaker(
      <AppShell nav={[{ key: 'main', items: [section] }]} navMode="rail" activeKey="audit">
        <p>Body</p>
      </AppShell>,
    );
    const trigger = screen.getByRole('button', { name: 'Settings' });
    expect(trigger).toHaveAttribute('data-active', 'true');
    expect(hoverBackgrounds(trigger)).not.toContain('transparent');
  });
});
