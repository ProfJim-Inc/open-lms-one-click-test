import { screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { makerAdditiveTokens } from '../../../../theme/tokens/additive';
import { TextArea } from '../TextArea';
import { declared, ruleOf, ruleWithin } from './css';

const THUMB = makerAdditiveTokens.scrollbar.thumb;
const FORCED = '@media (forced-colors: active)';
const NO_WEBKIT_BARS = '@supports not selector(::-webkit-scrollbar)';

function field(props: Parameters<typeof TextArea>[0] = {}) {
  renderMaker(<TextArea label="Notes" {...props} />);
  const area = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' });
  return { area, box: area.parentElement as HTMLElement };
}

describe('the field surface', () => {
  it('is a wrapper around the textarea, which paints nothing of its own', () => {
    const { area, box } = field();

    expect(box.tagName).toBe('DIV');
    expect(ruleOf(box)).toMatch(/border-radius:12px/);
    expect(ruleOf(box)).toMatch(/box-shadow:inset 0 0 0 1px/);
    expect(ruleOf(area)).toContain('background:transparent;');
    expect(ruleOf(area)).not.toContain('box-shadow');
    expect(ruleOf(area)).toContain('outline:none');
  });

  it('shows the focus ring on the wrapper when the textarea has focus', () => {
    const { area, box } = field();

    expect(ruleOf(box, ':focus-within')).toMatch(/box-shadow:inset 0 0 0 1px/);
    expect(ruleOf(area, ':focus')).toBe('');
  });

  it('moves nothing between rest, hover and focus: only the fill and the edge change', () => {
    const { box } = field();

    for (const state of [':hover', ':focus-within']) {
      expect(declared(ruleOf(box, state)).sort()).toEqual(['background', 'box-shadow']);
    }
  });

  it.each([
    ['an error', { error: 'Enter the notes.' }, 'data-invalid'],
    ['read-only', { readOnly: true }, 'data-readonly'],
    ['disabled', { disabled: true }, 'data-disabled'],
  ])('takes the look of %s on the wrapper', (_what, props, attribute) => {
    const { area, box } = field(props);

    expect(box).toHaveAttribute(attribute, 'true');
    expect(area).not.toHaveAttribute(attribute);
  });
});

describe('the textarea inside', () => {
  it('still takes the ref, the rows and what else a textarea takes', () => {
    const ref = createRef<HTMLTextAreaElement>();
    const { area } = field({ ref, rows: 7, placeholder: 'One per line', name: 'notes' });

    expect(ref.current).toBe(area);
    expect(area).toHaveAttribute('rows', '7');
    expect(area).toHaveAttribute('placeholder', 'One per line');
    expect(area).toHaveAttribute('name', 'notes');
  });

  it('keeps its lines 12px clear of the edge, with clear bands that are part of its height', () => {
    const { area } = field();
    const style = getComputedStyle(area);

    expect(ruleOf(area)).toContain('box-sizing:border-box');
    expect(ruleOf(area)).toContain('border-color:transparent');
    expect(style.minHeight).toBe('120px');
    expect([style.borderTopWidth, style.borderBottomWidth]).toEqual(['12px', '12px']);
    expect([style.paddingTop, style.paddingBottom]).toEqual(['0px', '0px']);
  });

  it('keeps the same space left and right of its lines, the scrollbar’s room included', () => {
    const { area } = field();
    const style = getComputedStyle(area);
    const px = (value: string) => Number.parseFloat(value);

    expect(px(style.paddingLeft) + px(style.borderLeftWidth)).toBe(12);
    expect(px(style.paddingRight) + px(style.borderRightWidth) + 6).toBe(14);
    expect(ruleOf(area)).toContain('scrollbar-gutter:stable');
  });
});

describe('the scrollbar inside the field', () => {
  it('is 6px, on a clear track, with a rounded thumb in the scrollbar colour', () => {
    const { area } = field();

    expect(ruleOf(area, '::-webkit-scrollbar')).toBe('width:6px;height:6px;');
    expect(ruleOf(area, '::-webkit-scrollbar-track')).toBe('background-color:transparent;');
    expect(ruleOf(area, '::-webkit-scrollbar-thumb')).toBe(
      `background-color:${THUMB};border-radius:9999px;`,
    );
  });

  it('sits a few px in from the right edge and clear of the rounded corners', () => {
    const { area } = field();
    const style = getComputedStyle(area);

    expect(style.borderRightWidth).toBe('4px');
    expect(Number.parseFloat(style.borderBottomWidth)).toBeGreaterThanOrEqual(12);
  });

  it('is thin, on a clear track, in a browser that draws its own bars', () => {
    const { area } = field();

    expect(ruleWithin(area, NO_WEBKIT_BARS)).toBe(
      `scrollbar-width:thin;scrollbar-color:${THUMB} transparent;`,
    );
  });
});

describe('forced colours', () => {
  it('keeps the clear bands, in the colour of the page, since a clear border is painted there', () => {
    const { area } = field();

    expect(ruleWithin(area, FORCED)).toBe('border-color:Canvas;');
  });

  it('keeps the thumb in a colour that is not taken away', () => {
    const { area } = field();

    expect(ruleWithin(area, FORCED, '::-webkit-scrollbar-thumb')).toBe(
      'background-color:CanvasText;',
    );
  });

  it('gives the wrapper an edge and a focus mark that do not rely on a shadow', () => {
    const { box } = field();

    expect(ruleWithin(box, FORCED)).toBe('outline:1px solid ButtonBorder;outline-offset:-1px;');
    expect(ruleWithin(box, FORCED, ':focus-within')).toBe('outline:2px solid Highlight;');
  });
});

describe('resizing by hand', () => {
  it('is up and down by default, on the wrapper, so the grip sits in the field’s own corner', () => {
    const { area, box } = field();

    expect(ruleOf(box)).toContain('resize:vertical;overflow:hidden;');
    expect(ruleOf(box)).toContain('min-height:min-content;');
    expect(ruleOf(area)).toContain('resize:none;');
  });

  it('can be turned off, for a field that sizes itself', () => {
    const { area, box } = field({ resize: 'none' });

    expect(ruleOf(box)).not.toContain('resize');
    expect(ruleOf(box)).not.toContain('overflow');
    expect(ruleOf(area)).toContain('resize:none;');
    expect(box).not.toHaveAttribute('resize');
    expect(area).not.toHaveAttribute('resize');
  });
});
