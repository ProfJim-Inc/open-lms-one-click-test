import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MotionPreference } from '../../../../motion/shared/MotionPreference';
import { renderMaker } from '../../../../test/render';
import { declarationsFor } from '../../../../test/rules';
import { makerTokens } from '../../../../theme';
import { AppShell } from '../AppShell';
import { EXAMPLE_NAV } from '../appShellExampleData';

const BOX = 200;
const { rail, text, space } = makerTokens;

// jsdom has no ResizeObserver: this one records what is watched and lets a test report a resize.
class WatchedSizes {
  static all: WatchedSizes[] = [];
  watched = new Set<Element>();
  constructor(readonly report: () => void) {
    WatchedSizes.all.push(this);
  }
  observe(target: Element): void {
    this.watched.add(target);
  }
  unobserve(target: Element): void {
    this.watched.delete(target);
  }
  disconnect(): void {
    this.watched.clear();
  }
}
const watched = (): Element[] => WatchedSizes.all.flatMap((sizes) => [...sizes.watched]);
const reportResize = (): void => act(() => WatchedSizes.all.forEach((sizes) => sizes.report()));

function renderRail(reducedMotion = false): { area: HTMLElement; container: HTMLElement } {
  vi.stubGlobal('ResizeObserver', WatchedSizes);
  const { container } = renderMaker(
    <MotionPreference reducedMotion={reducedMotion}>
      <AppShell
        nav={EXAMPLE_NAV}
        navMode="rail"
        activeKey="people"
        brand={<a href="#home">Brand</a>}
        account={<button type="button">Asha Rao</button>}
        accountPlacement="rail"
      >
        <p>Page body</p>
      </AppShell>
    </MotionPreference>,
  );
  const area = screen.getByRole('navigation', { name: 'Primary' }).parentElement as HTMLElement;
  return { area, container };
}

/** Gives the list `hidden` px more than its box shows, scrolled to `scrollTop`. */
function overflow(area: HTMLElement, hidden: number, scrollTop = 0): void {
  Object.defineProperties(area, {
    clientHeight: { value: BOX, configurable: true },
    scrollHeight: { value: BOX + hidden, configurable: true },
  });
  area.scrollTop = scrollTop;
  fireEvent.scroll(area);
}

const arrowsIn = (container: HTMLElement): HTMLElement[] => [
  ...container.querySelectorAll<HTMLElement>('[data-direction]'),
];
const shown = (container: HTMLElement): (string | undefined)[] =>
  arrowsIn(container).map((arrow) => arrow.dataset.direction);

afterEach(() => {
  WatchedSizes.all = [];
  vi.unstubAllGlobals();
});

describe('where the rail arrows are drawn', () => {
  it('outside the list, in the gap past its edge, so no item is ever under one', () => {
    const { area, container } = renderRail();
    overflow(area, 400, 100);
    const [up, down] = arrowsIn(container).map((arrow) => declarationsFor(arrow));
    expect(arrowsIn(container).every((arrow) => !area.contains(arrow))).toBe(true);
    expect([up?.position, up?.bottom, up?.top]).toEqual(['absolute', '100%', undefined]);
    expect([down?.position, down?.top, down?.bottom]).toEqual(['absolute', '100%', undefined]);
  });

  it('fit the gap they are drawn in: under the brand rule, over the foot rule', () => {
    const { area, container } = renderRail();
    overflow(area, 400, 100);
    const frame = area.parentElement as HTMLElement;
    const [up, down] = arrowsIn(container);
    const gapAbove = getComputedStyle(frame.previousElementSibling as Element).marginBottom;
    const gapBelow = getComputedStyle(frame.nextElementSibling as Element).marginTop;
    expect(Number(up?.querySelector('svg')?.getAttribute('height'))).toBeLessThanOrEqual(
      Number.parseFloat(gapAbove),
    );
    expect(declarationsFor(down as Element).height).toBe(gapBelow);
  });

  it('take no room from the list, so showing one cannot change what is hidden', () => {
    const { area, container } = renderRail();
    const before = declarationsFor(area);
    overflow(area, 400, 100);
    expect(shown(container)).toEqual(['up', 'down']);
    expect(declarationsFor(area)).toEqual(before);
    expect(Object.keys(before)).not.toContain('scroll-padding-block');
  });
});

describe('when a rail arrow shows', () => {
  it.each([
    ['nothing is hidden', 0, 0, []],
    ['only an item’s own padding is hidden below', 5, 0, []],
    ['only an item’s own padding is hidden above', 5, 5, []],
    ['items are hidden below', 400, 0, ['down']],
    ['items are hidden both ways', 400, 100, ['up', 'down']],
    ['the list is at its end', 400, 400, ['up']],
  ])('%s', (_case, hidden, scrollTop, arrows) => {
    const { area, container } = renderRail();
    overflow(area, hidden, scrollTop);
    expect(shown(container)).toEqual(arrows);
  });

  it('follows the list as it is scrolled to each end and back', () => {
    const { area, container } = renderRail();
    const seen = [0, 400, 0].map((scrollTop) => {
      overflow(area, 400, scrollTop);
      return shown(container);
    });
    expect(seen).toEqual([['down'], ['up'], ['down']]);
  });
});

describe('what the rail arrows watch', () => {
  it('the list as well as its box, so a list that grows in a box that does not is seen', () => {
    const { area, container } = renderRail();
    expect(watched()).toEqual(expect.arrayContaining([area, ...area.children]));
    Object.defineProperties(area, {
      clientHeight: { value: BOX, configurable: true },
      scrollHeight: { value: BOX + 400, configurable: true },
    });
    reportResize();
    expect(shown(container)).toEqual(['down']);
  });

  it('whatever is in the list after its items change', async () => {
    const { area } = renderRail();
    const added = area.appendChild(document.createElement('div'));
    await waitFor(() => expect(watched()).toContain(added));
  });
});

describe('a click on a rail arrow', () => {
  const clickDown = (reducedMotion: boolean): unknown => {
    const { area, container } = renderRail(reducedMotion);
    const scrollBy = vi.fn();
    area.scrollBy = scrollBy;
    overflow(area, 400);
    fireEvent.click(arrowsIn(container)[0] as HTMLElement);
    return scrollBy.mock.calls[0]?.[0];
  };

  it('moves the list smoothly', () => {
    expect(clickDown(false)).toEqual({ top: 96, behavior: 'smooth' });
  });

  it('moves it at once for a person who asked for less motion', () => {
    expect(clickDown(true)).toEqual({ top: 96, behavior: 'instant' });
  });

  it('moves it back up from the upper arrow', () => {
    const { area, container } = renderRail();
    const scrollBy = vi.fn();
    area.scrollBy = scrollBy;
    overflow(area, 400, 400);
    fireEvent.click(arrowsIn(container)[0] as HTMLElement);
    expect(scrollBy).toHaveBeenCalledWith({ top: -96, behavior: 'smooth' });
  });
});

describe('a rail arrow as a target', () => {
  it('is for the pointer only: out of the keyboard and screen reader order', () => {
    const { area, container } = renderRail();
    overflow(area, 400);
    const [arrow] = arrowsIn(container);
    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(arrow).toHaveAttribute('tabindex', '-1');
  });

  it('is 24px tall and as wide as the list, both ways', () => {
    const { area, container } = renderRail();
    overflow(area, 400, 100);
    const sizes = arrowsIn(container).map((arrow) => declarationsFor(arrow));
    expect(sizes.map((size) => size.height)).toEqual([`${space.lg}px`, `${space.lg}px`]);
    expect(sizes.map((size) => size['inset-inline'])).toEqual(['0', '0']);
  });
});

describe('the colour of a rail arrow', () => {
  // jsdom has no pointer: a hover rule reaches the arrow when its selector does without `:hover`.
  const hoverColours = (arrow: Element): string[] =>
    [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
      .filter((rule) => rule.selectorText.includes(':hover'))
      .filter((rule) => arrow.matches(rule.selectorText.replaceAll(':hover', '')))
      .map((rule) => rule.style.color);

  it('is the rail label’s, on no fill, and the rail’s own text colour under the pointer', () => {
    const { area, container } = renderRail();
    overflow(area, 400);
    const [arrow] = arrowsIn(container);
    const declared = declarationsFor(arrow as Element);
    expect([declared.color, declared.background]).toEqual([rail.label, 'none']);
    expect(hoverColours(arrow as Element)).toEqual([text.onAction]);
  });
});
