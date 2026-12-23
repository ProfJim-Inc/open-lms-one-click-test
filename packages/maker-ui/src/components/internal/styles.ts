import type { CSSObject, Theme } from '@mui/material/styles';

/** Maker focus-visible outline: 2px, 2px offset; teal, or paper on dark fills. */
export function focusRing(theme: Theme, tone: 'default' | 'onDark' = 'default'): CSSObject {
  const { width, offset } = theme.maker.focusRing;
  const colour = tone === 'onDark' ? theme.maker.border.focusedOnDark : theme.maker.border.focused;
  return {
    outline: `${width}px solid ${colour}`,
    outlineOffset: `${offset}px`,
  };
}

/** Transition on the given properties with Maker quick timing. */
export function quick(theme: Theme, properties: readonly string[]): string {
  const { duration, easing } = theme.maker.motion;
  return properties.map((p) => `${p} ${duration.quick}ms ${easing.standard}`).join(', ');
}

/** Hides an element visually while keeping it for assistive tech. */
export const visuallyHidden: CSSObject = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/** Unstyles a native button so a component can draw its own. */
export const resetButton: CSSObject = {
  appearance: 'none',
  border: 0,
  margin: 0,
  padding: 0,
  background: 'none',
  font: 'inherit',
  color: 'inherit',
  cursor: 'pointer',
};

/** A button at the size of a phone's main actions: 52px high, 14px corners, 16px text. */
export function phoneAction(theme: Theme): CSSObject {
  return {
    ...theme.typography.body,
    fontWeight: theme.typography.fontWeightMedium,
    minHeight: 52,
    borderRadius: theme.maker.corner.controlLg + 2,
  };
}

/** Widens the hit area to 44px on coarse pointers without changing the drawn size. */
export function touchTarget(height: number): CSSObject {
  const inset = Math.min(0, (height - 44) / 2);
  return {
    position: 'relative',
    '@media (pointer: coarse)': {
      '&::after': { content: '""', position: 'absolute', inset },
    },
  };
}
