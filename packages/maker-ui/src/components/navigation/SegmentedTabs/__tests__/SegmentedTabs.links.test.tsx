import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps, JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { renderMaker } from '../../../../test/render';
import { SegmentedTabs } from '../SegmentedTabs';
import type { SegmentedTab, SegmentedTabsProps } from '../SegmentedTabs.types';

const ITEMS: readonly SegmentedTab[] = [
  { value: 'connectors', label: 'Connectors', href: '/settings/connectors' },
  { value: 'audit', label: 'Audit log', href: '/settings/audit-log' },
  { value: 'retired', label: 'Retired', href: '/settings/retired', disabled: true },
  { value: 'local', label: 'Local' },
];

const tab = (name: string): HTMLElement => screen.getByRole('tab', { name });

function RouterLink(props: ComponentProps<'a'>): JSX.Element {
  return <a data-router-link="" {...props} />;
}

function renderTabs(props: Partial<SegmentedTabsProps> = {}): ReturnType<typeof vi.fn> {
  const onChange = vi.fn();
  renderMaker(<SegmentedTabs aria-label="Settings" items={ITEMS} onChange={onChange} {...props} />);
  return onChange;
}

/**
 * Records each click that reaches the page and whether the browser was left to follow it,
 * then stops it: jsdom cannot navigate.
 */
function watchClicks(): { followed: boolean[] } {
  const seen = { followed: [] as boolean[] };
  const record = (event: MouseEvent): void => {
    seen.followed.push(!event.defaultPrevented);
    event.preventDefault();
  };
  document.addEventListener('click', record);
  cleanups.push(() => document.removeEventListener('click', record));
  return seen;
}

const cleanups: (() => void)[] = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

describe('SegmentedTabs with link items', () => {
  it('draws an item with an href as a link that is still a tab in the roving order', () => {
    renderTabs({ value: 'audit' });
    expect(tab('Audit log').tagName).toBe('A');
    expect(tab('Audit log')).toHaveAttribute('href', '/settings/audit-log');
    expect(tab('Audit log')).toHaveAttribute('aria-selected', 'true');
    expect(tab('Audit log')).not.toHaveAttribute('type');
    expect(screen.getAllByRole('tab').map((item) => item.tabIndex)).toEqual([-1, 0, -1, -1]);
  });

  it('keeps an item without an href the button it was', () => {
    renderTabs();
    expect(tab('Local').tagName).toBe('BUTTON');
    expect(tab('Local')).toHaveAttribute('type', 'button');
    expect(tab('Local')).not.toHaveAttribute('href');
  });

  it('gives a link tab the pill look of a button tab', () => {
    renderTabs();
    const [link, button] = [tab('Audit log'), tab('Local')];
    expect(getComputedStyle(link).height).toBe(getComputedStyle(button).height);
    expect(getComputedStyle(link).borderRadius).toBe(getComputedStyle(button).borderRadius);
    expect(getComputedStyle(link).boxShadow).toBe(getComputedStyle(button).boxShadow);
    expect(link).toHaveStyle({ textDecoration: 'none' });
  });

  it('renders link items through `linkComponent`, and only them', () => {
    renderTabs({ linkComponent: RouterLink });
    expect(tab('Connectors')).toHaveAttribute('data-router-link');
    expect(tab('Connectors')).toHaveAttribute('href', '/settings/connectors');
    expect(tab('Local')).not.toHaveAttribute('data-router-link');
  });

  it('lets a plain click follow the link and reports the change', async () => {
    const clicks = watchClicks();
    const onChange = renderTabs();
    await userEvent.click(tab('Audit log'));
    expect(clicks.followed).toEqual([true]);
    expect(onChange.mock.calls).toEqual([['audit']]);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }])(
    'leaves a modified click (%o) to the browser without changing the tab',
    (modifier) => {
      const clicks = watchClicks();
      const onChange = renderTabs();
      fireEvent.click(tab('Audit log'), modifier);
      expect(clicks.followed).toEqual([true]);
      expect(onChange).not.toHaveBeenCalled();
    },
  );

  it('follows the link on Enter', async () => {
    const clicks = watchClicks();
    const onChange = renderTabs();
    tab('Audit log').focus();
    await userEvent.keyboard('{Enter}');
    expect(clicks.followed).toEqual([true]);
    expect(onChange.mock.calls).toEqual([['audit']]);
  });

  it('follows the link on Space, which a bare anchor ignores, without scrolling the page', async () => {
    const clicks = watchClicks();
    const onChange = renderTabs();
    tab('Audit log').focus();
    const unhandled = fireEvent.keyDown(tab('Audit log'), { key: ' ' });
    expect(unhandled).toBe(false);
    expect(clicks.followed).toEqual([true]);
    expect(onChange.mock.calls).toEqual([['audit']]);
  });

  it('only moves focus over link tabs with the arrows, even when activation is automatic', async () => {
    const clicks = watchClicks();
    const onChange = renderTabs();
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(tab('Audit log')).toHaveFocus();
    expect(tab('Connectors')).toHaveAttribute('aria-selected', 'true');
    expect(onChange).not.toHaveBeenCalled();
    expect(clicks.followed).toEqual([]);
  });

  it('still selects a button tab with the arrows beside link tabs', async () => {
    const onChange = renderTabs();
    tab('Audit log').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(tab('Local')).toHaveFocus();
    expect(onChange.mock.calls).toEqual([['local']]);
  });

  it('goes nowhere from a disabled link tab', async () => {
    const clicks = watchClicks();
    const onChange = renderTabs();
    await userEvent.click(tab('Retired'));
    expect(clicks.followed).toEqual([false]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('has no serious axe violations', async () => {
    const { container } = renderMaker(<SegmentedTabs aria-label="Settings" items={ITEMS} />);
    expect(await seriousAxeViolations(container)).toEqual([]);
  });
});
