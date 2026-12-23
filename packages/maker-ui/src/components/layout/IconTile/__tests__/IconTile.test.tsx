import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { computedColour } from '../../../../test/colour';
import { renderMaker } from '../../../../test/render';
import { makerAdditiveTokens, makerTokens } from '../../../../theme';
import { IconTile } from '../IconTile';
import { iconTileExamples } from '../IconTile.examples';

const { iconTile } = makerAdditiveTokens.card;

describe('IconTile', () => {
  it('draws a 32px teal-wash square with an 8px corner and teal ink', () => {
    const { container } = renderMaker(<IconTile>i</IconTile>);
    const tile = container.firstElementChild as HTMLElement;
    const style = getComputedStyle(tile);
    expect(style.width).toBe('32px');
    expect(style.height).toBe('32px');
    expect(style.backgroundColor).toBe(computedColour(iconTile.fill));
    expect(style.color).toBe(computedColour(iconTile.ink));
    expect(style.borderRadius).toBe(`${makerTokens.corner.default}px`);
    expect(style.flexShrink).toBe('0');
  });

  it('takes a size and hides itself from assistive tech', () => {
    const { container } = renderMaker(<IconTile size={40}>i</IconTile>);
    const tile = container.firstElementChild as HTMLElement;
    expect(getComputedStyle(tile).width).toBe('40px');
    expect(tile).toHaveAttribute('aria-hidden', 'true');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(iconTileExamples)).toEqual([]);
  });
});
