import type { CSSObject, Theme } from '@mui/material/styles';
import { quick } from './styles';

export type FieldSize = 'sm' | 'md' | 'lg';

/** Field heights: sm 40 (search), md 44 (Maker input), lg 48. */
export function fieldHeight(theme: Theme, size: FieldSize): number {
  const h = theme.maker.controlHeight;
  return { sm: h.md, md: h.input, lg: h.lg }[size];
}

/** The edge of a field, drawn inside it, with a focus ring round it when there is one. */
function edge(colour: string, ring?: string): string {
  const line = `inset 0 0 0 1px ${colour}`;
  return ring === undefined ? line : `${line}, ${ring}`;
}

function restState(theme: Theme): CSSObject {
  const { input, border } = theme.maker;
  return {
    // White, as in the final flow; the paper fill goes under on the page's own cream.
    background: input.color.fillFocus,
    color: input.color.text,
    borderRadius: input.radius.input,
    boxShadow: edge(border.input),
    transition: quick(theme, ['background-color', 'box-shadow']),
  };
}

/** Hover: a darker edge. */
export function fieldHoverState(theme: Theme): CSSObject {
  const { input, additive } = theme.maker;
  return { background: input.color.fillFocus, boxShadow: edge(additive.fieldHover.edge) };
}

function interactiveStates(theme: Theme, within: string): CSSObject {
  const { input, border, ring } = theme.maker;
  return {
    '&:hover': fieldHoverState(theme),
    [within]: { background: input.color.fillFocus, boxShadow: edge(border.focused, ring.focused) },
    '&[data-invalid="true"]': { boxShadow: edge(border.danger) },
    [`&[data-invalid="true"]${within.slice(1)}`]: {
      boxShadow: edge(border.danger, ring.dangerFocused),
    },
  };
}

// Read-only: inset fill and a quiet edge that stay put on hover and focus; focus keeps its ring.
function readOnlyStates(theme: Theme, within: string): CSSObject {
  const { surface, border, ring } = theme.maker;
  const still = { background: surface.inset, boxShadow: `inset 0 0 0 1px ${border.default}` };
  return {
    '&[data-readonly="true"], &[data-readonly="true"]:hover': { ...still, cursor: 'default' },
    [`&[data-readonly="true"]${within.slice(1)}`]: {
      background: surface.inset,
      boxShadow: edge(border.focused, ring.focused),
    },
    '&[data-readonly="true"] input': { cursor: 'default' },
  };
}

function lockedStates(theme: Theme, within: string): CSSObject {
  const c = theme.maker.input.color;
  return {
    ...readOnlyStates(theme, within),
    '&[data-disabled="true"]': {
      background: c.disabledFill,
      color: c.disabledText,
      boxShadow: 'none',
      cursor: 'not-allowed',
    },
  };
}

/**
 * Maker field surface: rest, hover, focus, error, read-only and disabled.
 * `within` is the focus pseudo-class: ':focus-within' for frames, ':focus' for bare inputs.
 */
export function fieldSurface(theme: Theme, within = '&:focus-within'): CSSObject {
  return {
    ...restState(theme),
    ...interactiveStates(theme, within),
    ...lockedStates(theme, within),
  };
}

/** A list filter that is set: `data-active="true"` takes the teal filter look. */
export function activeFilterLook(theme: Theme): CSSObject {
  const { bg, fg, edge } = theme.maker.additive.filterActive;
  const look = { background: bg, color: fg, fontWeight: theme.typography.fontWeightMedium };
  return {
    '&[data-active="true"]': { ...look, boxShadow: `inset 0 0 0 1px ${edge}` },
    '&[data-active="true"] svg': { color: fg },
  };
}

/** Bare text input inside a field frame. */
export function innerInput(theme: Theme): CSSObject {
  const { input } = theme.maker;
  return {
    ...theme.typography.fieldValue,
    // iPhones zoom the page into a field with smaller text than this. The lines stay 24px high.
    '@media (pointer: coarse)': { fontSize: 16, lineHeight: '24px' },
    flex: 1,
    minWidth: 0,
    height: '100%',
    border: 0,
    outline: 'none',
    padding: 0,
    background: 'transparent',
    color: 'inherit',
    '&::placeholder': { color: input.color.placeholder, opacity: 1 },
    '&:disabled': { cursor: 'not-allowed', color: input.color.disabledText },
    '&:-webkit-autofill': AUTOFILL_KEEPS_FRAME,
    '&:autofill': AUTOFILL_KEEPS_FRAME,
  };
}

// Browser autofill paints its own fill on the bare input, inside the rounded frame; delay it away.
const AUTOFILL_KEEPS_FRAME: CSSObject = {
  transition: 'background-color 0s 600000s, color 0s 600000s',
  WebkitTextFillColor: 'currentColor',
  caretColor: 'currentColor',
};
