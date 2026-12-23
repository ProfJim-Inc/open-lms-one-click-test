import { screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { computedColour } from '../../../../test/colour';
import { renderMaker } from '../../../../test/render';
import { flatShadow } from '../../../../test/shadow';
import { makerAdditiveTokens, makerTokens } from '../../../../theme';
import { PanelCard } from '../PanelCard';
import { panelCardExamples } from '../PanelCard.examples';

const { card } = makerAdditiveTokens;

describe('PanelCard', () => {
  it('draws the same flat surface as Card: fill, hairline edge, 20px corner, no shadow', () => {
    renderMaker(<PanelCard data-testid="inner">Body</PanelCard>);
    const style = getComputedStyle(screen.getByTestId('inner'));
    expect(flatShadow(style.backgroundImage)).toBe(flatShadow(card.surface));
    expect(style.borderTopColor).toBe(computedColour(card.edge));
    expect(style.borderRadius).toBe(`${card.corner}px`);
    expect(style.boxShadow).toBe('');
    expect(style.overflow).toBe('hidden');
  });

  it('pads the wrapper 16px with 24px under it', () => {
    renderMaker(<PanelCard data-testid="inner">Body</PanelCard>);
    const outer = screen.getByTestId('inner').parentElement as HTMLElement;
    const style = getComputedStyle(outer);
    expect(style.paddingTop).toBe(`${makerTokens.space.md}px`);
    expect(style.paddingBottom).toBe(`${makerTokens.space.lg}px`);
  });

  it('merges innerSx and outerSx and forwards the ref to the inner card', () => {
    const ref = createRef<HTMLDivElement>();
    renderMaker(
      <PanelCard ref={ref} data-testid="inner" innerSx={{ p: 6 }} outerSx={{ p: 0 }}>
        Body
      </PanelCard>,
    );
    const inner = screen.getByTestId('inner');
    expect(ref.current).toBe(inner);
    expect(getComputedStyle(inner).paddingTop).toBe('24px');
    expect(getComputedStyle(inner.parentElement as HTMLElement).paddingTop).toBe('0px');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(panelCardExamples)).toEqual([]);
  });
});
