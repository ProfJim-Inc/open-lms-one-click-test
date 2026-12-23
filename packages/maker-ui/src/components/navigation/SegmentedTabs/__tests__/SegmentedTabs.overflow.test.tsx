import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { renderMaker } from '../../../../test/render';
import { SegmentedTabs } from '../SegmentedTabs';
import type { SegmentedTab } from '../SegmentedTabs.types';

const ITEMS: readonly SegmentedTab[] = ['All', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9'].map(
  (label) => ({ value: label, label }),
);
const BACK = 'Scroll tabs back';
const FORWARD = 'Scroll tabs forward';
const ROW_WIDTH = 300;
const PILL_WIDTH = 100;
// Focus-ring pad (4) + arrow (32) + gap (8): what an arrow covers at an end of the row.
const ARROW_ZONE = 44;

/** jsdom has no layout: the row reports this content width inside a 300px box. */
function stubRow(contentWidth: number): void {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(contentWidth);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(ROW_WIDTH);
}

/** Lays the pills out 100px apart inside the 300px row, shifted by how far it has scrolled. */
function stubRects(): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function rect(
    this: HTMLElement,
  ) {
    if (this.getAttribute('role') !== 'tab') {
      return { left: 0, right: ROW_WIDTH } as DOMRect;
    }
    const row = this.parentElement as HTMLElement;
    const left = [...row.children].indexOf(this) * PILL_WIDTH - row.scrollLeft;
    return { left, right: left + PILL_WIDTH } as DOMRect;
  });
}

/** A ResizeObserver whose notifications the test sends, as a late web font or a turned screen would. */
function stubObserver(): { resize: () => void } {
  const callbacks: (() => void)[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        callbacks.push(callback);
      }
      observe(): void {}
      disconnect(): void {}
    },
  );
  return { resize: () => act(() => callbacks.forEach((callback) => callback())) };
}

const list = (): HTMLElement => screen.getByRole('tablist');
const row = (): HTMLElement => list().parentElement as HTMLElement;
const arrow = (name: string): HTMLElement | null => screen.queryByRole('button', { name });
const tab = (name: string): HTMLElement => screen.getByRole('tab', { name });

function scrollTo(left: number): void {
  list().scrollLeft = left;
  fireEvent.scroll(list());
}

function renderTabs(props: Partial<Parameters<typeof SegmentedTabs>[0]> = {}) {
  return renderMaker(<SegmentedTabs aria-label="Grade" items={ITEMS} {...props} />);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (Element.prototype as Partial<Element>).scrollIntoView;
});

describe('SegmentedTabs when every pill fits', () => {
  it('draws no arrows and no fade, and never scrolls the row', () => {
    stubRow(ROW_WIDTH);
    stubRects();
    renderTabs({ defaultValue: 'Grade 9' });
    expect(screen.queryByRole('button')).toBeNull();
    expect(row()).not.toHaveAttribute('data-more');
    expect(list().scrollLeft).toBe(0);
  });
});

describe('SegmentedTabs when the pills overflow', () => {
  it('at the start shows only the forward arrow and fades only the end', () => {
    stubRow(500);
    renderTabs();
    expect(arrow(FORWARD)).toBeInTheDocument();
    expect(arrow(BACK)).toBeNull();
    expect(row()).toHaveAttribute('data-more', 'end');
  });

  it('in the middle shows both arrows and fades both ends', () => {
    stubRow(500);
    renderTabs();
    scrollTo(100);
    expect(arrow(BACK)).toBeInTheDocument();
    expect(arrow(FORWARD)).toBeInTheDocument();
    expect(row()).toHaveAttribute('data-more', 'both');
  });

  it('at the end shows only the back arrow and fades only the start', () => {
    stubRow(500);
    renderTabs();
    scrollTo(200);
    expect(arrow(BACK)).toBeInTheDocument();
    expect(arrow(FORWARD)).toBeNull();
    expect(row()).toHaveAttribute('data-more', 'start');
  });

  it('scrolls a 240px step each way from the arrows', async () => {
    stubRow(900);
    renderTabs();
    scrollTo(300);
    const scrollBy = (list().scrollBy = vi.fn());
    await userEvent.click(arrow(FORWARD) as HTMLElement);
    await userEvent.click(arrow(BACK) as HTMLElement);
    expect(scrollBy.mock.calls).toEqual([
      [{ left: 240, behavior: 'smooth' }],
      [{ left: -240, behavior: 'smooth' }],
    ]);
  });

  it('keeps the arrows out of the tablist, as named buttons that do not submit a form', () => {
    stubRow(500);
    renderTabs();
    scrollTo(100);
    expect(within(list()).queryByRole('button')).toBeNull();
    expect([...list().children].every((child) => child.getAttribute('role') === 'tab')).toBe(true);
    for (const name of [BACK, FORWARD]) {
      expect(arrow(name)).toHaveAttribute('type', 'button');
      expect(row()).toContainElement(arrow(name));
    }
  });

  it('names the arrows from `labels`', () => {
    stubRow(500);
    renderTabs({ labels: { scrollForward: 'Weiter' } });
    expect(arrow('Weiter')).toBeInTheDocument();
  });

  it('lays the arrows over the row, so the row and its pills are the same with and without them', () => {
    stubRow(500);
    renderTabs();
    const before = { node: list(), className: list().className, pills: [...list().children] };
    scrollTo(100);
    expect(arrow(BACK)).toHaveStyle({ position: 'absolute' });
    expect(arrow(FORWARD)).toHaveStyle({ position: 'absolute' });
    expect(list()).toBe(before.node);
    expect(list().className).toBe(before.className);
    expect(list()).not.toHaveAttribute('style');
    expect([...list().children]).toEqual(before.pills);
  });

  it('hides the native scrollbar', () => {
    stubRow(500);
    renderTabs();
    expect(list()).toHaveStyle({ scrollbarWidth: 'none' });
  });

  it('has no serious axe violations with both arrows showing', async () => {
    stubRow(500);
    const { container } = renderTabs();
    scrollTo(100);
    expect(await seriousAxeViolations(container)).toEqual([]);
  });
});

describe('SegmentedTabs keeping a pill in view', () => {
  it('scrolls only the row to the selected pill on first render, clear of the arrow', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    stubRow(500);
    stubRects();
    renderTabs({ defaultValue: 'Grade 9' });
    expect(list().scrollLeft).toBe(500 - (ROW_WIDTH - ARROW_ZONE));
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('follows the selection when it changes', () => {
    stubRow(500);
    stubRects();
    const { rerender } = renderTabs({ value: 'All' });
    scrollTo(0);
    rerender(<SegmentedTabs aria-label="Grade" items={ITEMS} value="Grade 8" />);
    expect(list().scrollLeft).toBe(400 - (ROW_WIDTH - ARROW_ZONE));
  });

  it('brings the selected pill back when the row is laid out again', () => {
    const observer = stubObserver();
    stubRow(500);
    stubRects();
    renderTabs({ defaultValue: 'Grade 9' });
    list().scrollLeft = 150;
    observer.resize();
    expect(list().scrollLeft).toBe(500 - (ROW_WIDTH - ARROW_ZONE));
  });

  it('brings a pill into view when the keyboard moves focus to it', async () => {
    stubRow(500);
    stubRects();
    renderTabs({ activation: 'manual' });
    await userEvent.tab();
    await userEvent.keyboard('{End}');
    expect(tab('Grade 9')).toHaveFocus();
    expect(list().scrollLeft).toBe(500 - (ROW_WIDTH - ARROW_ZONE));
  });

  it('leaves the row where the person scrolled it while the selection stays put', () => {
    stubRow(500);
    stubRects();
    renderTabs();
    scrollTo(100);
    scrollTo(200);
    expect(list().scrollLeft).toBe(200);
  });
});

describe('SegmentedTabs when a focused arrow goes away', () => {
  it('moves focus to the selected tab without scrolling back to it', async () => {
    stubRow(500);
    stubRects();
    renderTabs({ defaultValue: 'Grade 9' });
    fireEvent.scroll(list());
    list().scrollBy = vi.fn();
    await userEvent.click(arrow(BACK) as HTMLElement);
    expect(arrow(BACK)).toHaveFocus();
    scrollTo(0);
    expect(arrow(BACK)).toBeNull();
    expect(tab('Grade 9')).toHaveFocus();
    expect(list().scrollLeft).toBe(0);
  });

  it('leaves focus alone when it is somewhere else', () => {
    stubRow(500);
    renderMaker(
      <>
        <SegmentedTabs aria-label="Grade" items={ITEMS} />
        <button type="button">Elsewhere</button>
      </>,
    );
    scrollTo(100);
    (arrow(BACK) as HTMLElement).focus();
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    elsewhere.focus();
    scrollTo(0);
    expect(elsewhere).toHaveFocus();
  });
});

describe('SegmentedTabs as segmented', () => {
  it('stays a bare track: no scroll row around it and no arrows, whatever its size', () => {
    stubRow(500);
    const { container } = renderTabs({ variant: 'segmented' });
    expect(list().parentElement).toBe(container);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
