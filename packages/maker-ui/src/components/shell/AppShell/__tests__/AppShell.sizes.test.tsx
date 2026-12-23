import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { declarationsFor } from '../../../../test/rules';
import { renderMaker } from '../../../../test/render';
import { stubViewport } from '../../../../test/viewport';
import { AppShell } from '../AppShell';
import type { AppShellProps } from '../AppShell.types';
import { EXAMPLE_NAV } from '../appShellExampleData';
import { ShellLockup } from '../ShellLockup';

function renderAt(width: number, height: number, props: Partial<AppShellProps> = {}) {
  stubViewport(width, height);
  return renderMaker(
    <AppShell nav={EXAMPLE_NAV} navMode="compact" activeKey="people" {...props}>
      <p>Page body</p>
    </AppShell>,
  );
}
const layoutOf = (container: HTMLElement) =>
  container.querySelector('[data-layout]')?.getAttribute('data-layout');

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.style.overflow = '';
});

describe('which shell a window gets', () => {
  it.each([
    [360, 800, 'phone'],
    [390, 844, 'phone'],
    [759, 1000, 'phone'],
    [844, 390, 'phone'],
    [800, 360, 'phone'],
    [1280, 499, 'phone'],
    [1280, 500, 'rail'],
    [768, 1024, 'rail'],
    [1024, 600, 'rail'],
    [1024, 768, 'rail'],
    [1280, 720, 'rail'],
    [1920, 1080, 'rail'],
  ])('%i x %i: %s', (width, height, layout) => {
    expect(layoutOf(renderAt(width, height).container)).toBe(layout);
  });
});

describe('the rail on a high window', () => {
  const places = (count: number): AppShellProps['nav'] => [
    {
      key: 'all',
      items: Array.from({ length: count }, (_, index) => ({
        key: `place-${index}`,
        label: `Place ${index}`,
        href: `#${index}`,
        icon: <span />,
      })),
    },
  ];
  const listOf = (count: number): Element =>
    renderAt(1440, 900, { nav: places(count) }).container.querySelector(
      'nav[data-layout="rail"] ul',
    ) as Element;

  it('spreads six places from under the brand to over the account', () => {
    const list = listOf(6);
    const nav = list.closest('nav') as Element;
    const grown = [nav, list.parentElement as Element, list].map(
      (part) => declarationsFor(part).flex,
    );
    expect(grown).toEqual(['1 0 auto', '1 0 auto', '1 0 auto']);
    expect(declarationsFor(nav.parentElement as Element).display).toBe('flex');
    expect(declarationsFor(list)['justify-content']).toBe('space-between');
  });

  it('keeps fewer places together at the top', () => {
    expect(declarationsFor(listOf(5))['justify-content']).toBeUndefined();
  });
});

describe('the rail on a low window', () => {
  it('gives up spacing little by little, by the height it has', () => {
    const { container } = renderAt(1280, 620, {
      brand: <ShellLockup href="/" label="Home" word="" mark="◆" />,
      account: <button type="button">Asha Rao</button>,
      accountPlacement: 'rail',
    });
    const panel = container.querySelector('[data-layout="rail"] div[data-layout="rail"]');
    expect(declarationsFor(panel as Element)['--maker-rail-room']).toMatch(
      /^clamp\(0px, calc\(\(var\(--maker-shell-height, 100dvh\) - 540px\) \/ 33\.75\), 8px\)$/,
    );
  });
});

describe('the phone bar', () => {
  it('names where the person is, in place of the topbar title', () => {
    renderAt(844, 390, { title: 'Riverside', phoneTitle: 'People' });
    const bar = within(screen.getByRole('banner'));
    expect([bar.queryByText('People'), bar.queryByText('Riverside')]).toEqual([
      expect.anything(),
      null,
    ]);
  });

  it('leaves the rail without a topbar when that is all there is', () => {
    renderAt(1280, 720, { phoneTitle: 'People' });
    expect(screen.queryByRole('banner')).toBeNull();
  });
});

describe('the account in the phone drawer', () => {
  it('is drawn in the open drawer only', async () => {
    renderAt(844, 390, { drawerAccount: <button type="button">Sign out</button> });
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const drawer = within(screen.getByRole('dialog'));
    expect(drawer.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('is not drawn beside the rail', () => {
    renderAt(1280, 720, { drawerAccount: <button type="button">Sign out</button> });
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });
});
