import type { MakerExample } from '../../examples/types';
import { act } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExamplePreviewProvider } from '../../examples/preview';
import { makerTokens } from '../../theme/tokens';
import { STAT_CARD_ROWS } from '../Skeleton/SkeletonPresets.styles';
import { countUpExamples } from '../CountUp/CountUp.examples';
import { revealExamples } from '../Reveal/Reveal.examples';
import { skeletonExamples } from '../Skeleton/Skeleton.examples';
import { renderMaker } from './helpers/render';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const ALL = [skeletonExamples, revealExamples, countUpExamples].flatMap((set) =>
  set.examples.map((example) => ({ component: set.component, example })),
);

function renderExample(render: () => JSX.Element, loading: boolean) {
  const Render = render;
  const view = renderMaker(
    <ExamplePreviewProvider value={{ loading }}>
      <Render />
    </ExamplePreviewProvider>,
  );
  act(() => void vi.advanceTimersByTime(1000));
  return view;
}

function gapOf(container: HTMLElement, which: string): { row: string; column: string } {
  const grid = container.querySelector<HTMLElement>(`[data-example-grid="${which}"]`);
  if (!grid) {
    throw new Error(`no ${which} grid`);
  }
  const style = getComputedStyle(grid);
  return { row: style.rowGap || style.gap, column: style.columnGap || style.gap };
}

function firstExample(): MakerExample {
  const example = skeletonExamples.examples[0];
  if (!example) {
    throw new Error('skeleton examples are empty');
  }
  return example;
}

describe('motion examples layout', () => {
  it.each(ALL)('$component / $example.title is never empty while loading', ({ example }) => {
    const { container } = renderExample(example.render, true);
    expect(container.querySelectorAll('[data-maker-skeleton]').length).toBeGreaterThan(0);
  });

  it.each(ALL)('$component / $example.title is never empty when loaded', ({ example }) => {
    const { container } = renderExample(example.render, false);
    const blocks = container.querySelectorAll('[data-maker-skeleton]').length;
    const text = container.textContent?.trim().length ?? 0;
    expect(blocks + text).toBeGreaterThan(0);
  });

  it('skeleton and loaded stat grids share the Maker md gap, so the swap does not shift', () => {
    const demo = firstExample().render;
    const skeleton = gapOf(renderExample(demo, true).container, 'skeleton');
    const loaded = gapOf(renderExample(demo, false).container, 'loaded');
    const md = `${makerTokens.space.md}px`;
    expect(skeleton).toEqual({ row: md, column: md });
    expect(loaded).toEqual(skeleton);
  });

  it('skeleton and loaded stat cards share the v14 anatomy and fixed rows (same height)', () => {
    const demo = firstExample().render;
    const box = (loading: boolean, which: string) => {
      const { container } = renderExample(demo, loading);
      const card = container.querySelector<HTMLElement>(`[data-stat-card="${which}"]`);
      if (!card) {
        throw new Error(`no ${which} stat card`);
      }
      const s = getComputedStyle(card);
      return {
        rows: s.gridTemplateRows,
        gap: s.rowGap || s.gap,
        padding: [s.paddingTop, s.paddingBottom],
        border: [s.borderTopWidth, s.borderBottomWidth],
        children: card.children.length,
        className: card.className.split(' ').find((c) => c.startsWith('css-')),
      };
    };
    const { top, value, note } = STAT_CARD_ROWS;
    // statValue 28px x 1.15 rounds up to a 33px value row.
    expect(value).toBe(33);
    const skeleton = box(true, 'skeleton');
    expect(skeleton.rows).toBe(`${top}px ${value}px ${note}px`);
    expect(skeleton.children).toBe(3);
    expect(box(false, 'loaded')).toEqual(skeleton);
  });
});
