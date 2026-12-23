import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import CardMedia from '@mui/material/CardMedia';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { computedColour } from '../../test/colour';
import { renderMaker } from '../../test/render';
import { flatShadow } from '../../test/shadow';
import { createMakerTheme } from '../createMakerTheme';
import { makerAdditiveTokens, makerTokens } from '../tokens';

const { card } = makerAdditiveTokens;
const AREA = '.MuiCardActionArea-root';

type Rules = Record<string, unknown>;
function cardRoot(): Rules {
  const root = createMakerTheme().components?.MuiCard?.styleOverrides?.root;
  return root as Rules;
}

describe('Maker card theme', () => {
  it.each([undefined, 'elevation', 'outlined', 'inset', 'raised', 'elevated'] as const)(
    'draws the %s variant flat: final-flow fill, hairline edge, 20px corner, no shadow',
    (variant) => {
      renderMaker(
        <Card data-testid="card" {...(variant ? { variant } : {})}>
          Body
        </Card>,
      );
      const style = getComputedStyle(screen.getByTestId('card'));
      expect(style.boxShadow).toBe('none');
      expect(style.borderTopColor).toBe(computedColour(card.edge));
      expect(style.borderTopWidth).toBe(`${makerTokens.borderWidth.default}px`);
      expect(style.borderRadius).toBe('20px');
      expect(flatShadow(style.backgroundImage)).toBe(flatShadow(card.surface));
    },
  );

  it('is solid and needs no backdrop blur, which is slow to scroll', () => {
    expect(card.surface).not.toMatch(/rgba|transparent/);
    expect(cardRoot().backdropFilter).toBeUndefined();
  });

  it('marks hover on the edge and keyboard focus with the ring, and nothing else', () => {
    const root = cardRoot();
    expect(root[`&:has(${AREA}:hover)`]).toEqual({ borderColor: card.edgeHover });
    expect(root[`&:has(${AREA}:focus-visible)`]).toEqual({
      borderColor: card.edgeFocus,
      boxShadow: card.focusRing,
    });
    expect(root.variants).toBeUndefined();
  });

  it('insets media 4px from the edge and pads content 16/16/20 with a 4px gap', () => {
    renderMaker(
      <Card>
        <CardMedia data-testid="media" component="div" image="/shot.png" />
        <CardContent data-testid="content">Title</CardContent>
      </Card>,
    );
    const media = getComputedStyle(screen.getByTestId('media'));
    expect(media.marginTop).toBe('4px');
    expect(media.width).toBe('calc(100% - 8px)');
    expect(media.borderRadius).toBe(`${makerTokens.corner.container}px`);
    const content = getComputedStyle(screen.getByTestId('content'));
    expect(content.paddingTop).toBe('16px');
    expect(content.paddingBottom).toBe('20px');
    expect(content.gap).toBe('4px');
  });

  it('dims media on hover, fades it when disabled and holds it still under reduced motion', () => {
    const area = createMakerTheme().components?.MuiCardActionArea?.styleOverrides?.root as Rules;
    const media = '& .MuiCardMedia-root';
    expect(area['&:hover']).toEqual({
      backgroundColor: card.surfaceHover,
      [media]: { filter: card.media.hoverFilter },
    });
    expect(area['&:focus-visible']).toEqual({ backgroundColor: 'transparent' });
    expect(area['&:active']).toEqual({ backgroundColor: card.surfacePressed });
    expect(area['&.Mui-disabled']).toEqual({ [media]: { opacity: card.media.disabledOpacity } });
    expect(area['@media (prefers-reduced-motion: reduce)']).toEqual({
      [media]: { transition: 'none' },
    });
  });

  it('takes keyboard focus on the action area', async () => {
    renderMaker(
      <Card>
        <CardActionArea>Open course</CardActionArea>
      </Card>,
    );
    await userEvent.tab();
    const area = screen.getByRole('button', { name: 'Open course' });
    expect(area).toHaveFocus();
    expect(area).toHaveClass('Mui-focusVisible');
  });
});
