import { describe, expect, it } from 'vitest';
import { createMakerTheme } from '../../../../theme/createMakerTheme';
import { makerAdditiveTokens, makerTokens } from '../../../../theme/tokens';
import { actionPaints, actionStates, disabledPaint } from '../Button.paint';

const theme = createMakerTheme();

describe('Button paints mirror the Maker app', () => {
  it('brightens the primary on hover to teal 500, not the darker actionHover', () => {
    const { rest, hover, pressed } = actionPaints(theme, 'primary');
    expect(rest.bg).toBe(makerTokens.surface.action);
    expect(hover.bg).toBe(makerTokens.teal['500']);
    expect(hover.bg).not.toBe(makerTokens.surface.actionHover);
    expect(hover.image).toBe(makerTokens.gradients.actionPrimaryHover);
    expect([rest.shadow, hover.shadow]).toEqual(['none', 'none']);
    expect(pressed.bg).toBe(makerTokens.surface.actionPressed);
    expect(rest.border).toBe(makerTokens.teal['800']);
  });

  it('draws danger flat in red with the error 900 edge', () => {
    const { rest, hover, pressed } = actionPaints(theme, 'danger');
    expect(rest.bg).toBe(makerTokens.status.error.solid);
    expect(rest.border).toBe(makerAdditiveTokens.actionBorder.danger);
    expect(rest.shadow).toBe('none');
    expect(hover.image).toBe(makerAdditiveTokens.actionGradients.actionDangerHover);
    expect(pressed.shadow).toBe(makerTokens.shadows.actionPrimaryPressed);
  });

  it('keeps the secondary white with the cream gradient, and flat', () => {
    const { rest, hover, pressed } = actionPaints(theme, 'secondary');
    expect(rest.bg).toBe(makerTokens.surface.actionSecondary);
    expect(rest.border).toBe(makerTokens.border.bold);
    expect(hover.shadow).toBe('none');
    expect(pressed.image).toBe(makerAdditiveTokens.actionGradients.actionSecondaryPressed);
  });

  it('washes the tertiary with tertiaryHover and tertiaryPressed', () => {
    const { rest, hover, pressed } = actionPaints(theme, 'tertiary');
    expect(rest.bg).toBe('transparent');
    expect(hover.bg).toBe(makerTokens.surface.tertiaryHover);
    expect(pressed.bg).toBe(makerTokens.surface.tertiaryPressed);
  });

  it('greys disabled with surface.disabled and keeps the fill while loading', () => {
    expect(disabledPaint(theme)).toMatchObject({
      bg: makerTokens.surface.disabled,
      color: makerTokens.text.disabled,
    });
    const states = actionStates(theme, actionPaints(theme, 'primary'));
    expect(states['&[aria-busy="true"]']).toMatchObject({
      backgroundColor: makerTokens.surface.action,
    });
  });
});
