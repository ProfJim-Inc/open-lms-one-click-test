import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makerAdditiveTokens, makerTokens } from '../tokens';

const jsonPath = resolve(__dirname, '../tokens/maker-tokens.json');
const sourceJson: unknown = JSON.parse(readFileSync(jsonPath, 'utf8'));

describe('makerTokens', () => {
  it('re-exports the Maker token JSON verbatim', () => {
    expect(makerTokens).toEqual(sourceJson);
  });

  it('carries the motion tokens from the JSON', () => {
    expect(makerTokens.motion.duration.quick).toBe(150);
    expect(makerTokens.motion.easing.standard).toBe('cubic-bezier(0.2, 0, 0, 1)');
  });

  it('anchors the brand teal and the paper page', () => {
    expect(makerTokens.teal['600']).toBe('#10515A');
    expect(makerTokens.surface.page).toBe('#FCF6EC');
  });
});

describe('makerAdditiveTokens', () => {
  it('holds the v14 swatch edge', () => {
    expect(makerAdditiveTokens.swatch.edge).toBe('rgba(26, 29, 28, 0.12)');
  });

  it('holds the v14 colour-picker thumbs', () => {
    expect(makerAdditiveTokens.colourThumb.fill).toBe(makerTokens.paper.white);
    expect(makerAdditiveTokens.colourThumb.shade).toBe(
      '0 0 0 1px rgba(0, 0, 0, 0.25), 0 1px 3px rgba(0, 0, 0, 0.3)',
    );
  });

  it('holds the v14 lilac stat tint', () => {
    expect(makerAdditiveTokens.statTint.lilac).toEqual({ bg: '#EEE8F6', fg: '#4F3F7A' });
  });

  it('holds the Maker app secondary and danger action tokens', () => {
    const { actionGradients, actionShadows } = makerAdditiveTokens;
    expect(actionGradients.actionSecondary).toBe(
      'linear-gradient(180deg, #FFFFFF 0%, #F8F3EA 100%)',
    );
    expect(actionGradients.actionDanger).toBe('linear-gradient(180deg, #B0402A 0%, #A4361F 100%)');
    expect(actionShadows.actionDangerHover).toBe(
      'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 10px 24px -8px rgba(164, 54, 31, 0.5)',
    );
  });

  it('holds the Maker app danger edge (error 900)', () => {
    expect(makerAdditiveTokens.actionBorder.danger).toBe('#6E2313');
  });

  it('never shadows a JSON gradient or shadow name', () => {
    const { actionGradients, actionShadows } = makerAdditiveTokens;
    for (const key of Object.keys(actionGradients)) {
      expect(Object.keys(makerTokens.gradients)).not.toContain(key);
    }
    for (const key of Object.keys(actionShadows)) {
      expect(Object.keys(makerTokens.shadows)).not.toContain(key);
    }
  });

  it('builds lozenge tones from the JSON palette', () => {
    const { lozenge } = makerAdditiveTokens;
    expect(lozenge.neutral).toEqual({
      bg: makerTokens.stone['200'],
      fg: makerTokens.ink['700'],
      border: makerTokens.stone['300'],
    });
    expect(lozenge.info).toEqual({
      bg: '#CFE3E2',
      fg: makerTokens.teal['800'],
      border: makerTokens.teal['200'],
    });
    expect(lozenge.warning.border).toBe(makerTokens.gold['200']);
    expect(lozenge.error).toEqual({ bg: '#F2D2C7', fg: '#7E2815', border: '#E5AE9C' });
  });

  it('holds the v14 overlay sizes', () => {
    const { overlay } = makerAdditiveTokens;
    expect(overlay.dialogWidth).toEqual({ sm: 400, md: 480, lg: 720, xl: 1100 });
    expect(overlay.drawerWidth.md).toBe(560);
    expect([overlay.menuMinWidth, overlay.toastMaxWidth, overlay.tooltipMaxWidth]).toEqual([
      220, 360, 240,
    ]);
  });

  it('holds ascending breakpoints starting at 0', () => {
    const values = Object.values(makerAdditiveTokens.breakpoints);
    expect(values[0]).toBe(0);
    expect([...values].sort((a, b) => a - b)).toEqual(values);
  });

  it("keeps the Maker app's scales apart from the JSON's", () => {
    const { appScale, card } = makerAdditiveTokens;
    expect(appScale.teal[600]).toBe('#254f59');
    expect(makerTokens.teal['600']).toBe('#10515A');
    expect(card.surfaceHover).toBe(appScale.earth[75]);
  });

  it('names the design colours the JSON lacks, and none it already holds', () => {
    const { paper500, goldSheen } = makerAdditiveTokens.designColour;
    const json = JSON.stringify(sourceJson).toUpperCase();
    for (const colour of [paper500, goldSheen.top, goldSheen.bottom]) {
      expect(json).not.toContain(colour);
    }
  });

  it('never redefines a key that exists in the JSON', () => {
    const jsonKeys = Object.keys(makerTokens);
    for (const key of Object.keys(makerAdditiveTokens)) {
      expect(jsonKeys).not.toContain(key);
    }
  });
});
