import type { CSSObject, Theme } from '@mui/material/styles';
import type { ButtonVariant } from './Button.types';

// Mirrors the Maker design's button styles (primary, destructive, secondary, ghost, disabled), flat
// as in the LMS admin's final flow: no shadow under them, only the inset one while pressed.

/** One interaction state of an action: fill, sheen, edge, ink and elevation. */
export interface ActionPaint {
  bg: string;
  image: string;
  border: string;
  color: string;
  shadow: string;
}

export interface ActionPaints {
  rest: ActionPaint;
  hover: ActionPaint;
  pressed: ActionPaint;
}

function primary(theme: Theme): ActionPaints {
  const { surface, gradients: g, shadows: s, text, scale } = theme.maker;
  const base = { border: scale.teal['800'], color: text.onAction };
  return {
    rest: { ...base, bg: surface.action, image: g.actionPrimary, shadow: 'none' },
    // The Maker primary brightens on hover.
    hover: {
      ...base,
      bg: scale.teal['500'],
      image: g.actionPrimaryHover,
      shadow: 'none',
    },
    pressed: {
      ...base,
      bg: surface.actionPressed,
      image: g.actionPrimaryPressed,
      shadow: s.actionPrimaryPressed,
    },
  };
}

function secondary(theme: Theme): ActionPaints {
  const { surface, gradients: g, shadows: s, text, border } = theme.maker;
  const base = { border: border.bold, color: text.primary, bg: surface.actionSecondary };
  return {
    rest: { ...base, image: g.actionSecondary, shadow: 'none' },
    hover: { ...base, image: g.actionSecondaryHover, shadow: 'none' },
    pressed: { ...base, image: g.actionSecondaryPressed, shadow: s.actionSecondaryPressed },
  };
}

function tertiary(theme: Theme): ActionPaints {
  const { surface, scale } = theme.maker;
  const base = { border: 'transparent', image: 'none', shadow: 'none' };
  return {
    rest: { ...base, bg: 'transparent', color: scale.teal['600'] },
    hover: { ...base, bg: surface.tertiaryHover, color: scale.teal['800'] },
    pressed: { ...base, bg: surface.tertiaryPressed, color: scale.teal['800'] },
  };
}

function danger(theme: Theme): ActionPaints {
  const { status, gradients: g, shadows: s, text, additive } = theme.maker;
  const base = {
    border: additive.actionBorder.danger,
    color: text.onAction,
    bg: status.error.solid,
  };
  return {
    rest: { ...base, image: g.actionDanger, shadow: 'none' },
    hover: { ...base, image: g.actionDangerHover, shadow: 'none' },
    pressed: { ...base, image: g.actionDangerPressed, shadow: s.actionPrimaryPressed },
  };
}

const PAINTERS: Record<ButtonVariant, (theme: Theme) => ActionPaints> = {
  primary,
  secondary,
  tertiary,
  danger,
};

/** Token paints for an action variant. */
export function actionPaints(theme: Theme, variant: ButtonVariant): ActionPaints {
  return PAINTERS[variant](theme);
}

/** CSS for one paint. */
export function paint(p: ActionPaint): CSSObject {
  return {
    backgroundColor: p.bg,
    backgroundImage: p.image,
    borderColor: p.border,
    color: p.color,
    boxShadow: p.shadow,
  };
}

/** Maker app DISABLED: `surface.disabled` fill, `text.disabled` ink, no edge or shadow. */
export function disabledPaint(theme: Theme): ActionPaint {
  const { surface, text } = theme.maker;
  return {
    bg: surface.disabled,
    image: 'none',
    border: 'transparent',
    color: text.disabled,
    shadow: 'none',
  };
}

// A loading button may be `aria-disabled` as well, and keeps its fill.
const DISABLED = '&:disabled, &[aria-disabled="true"]:not([aria-busy="true"])';

/** Rest, hover (lift), pressed (inset) and disabled; a loading action keeps its rest fill. */
export function actionStates(theme: Theme, paints: ActionPaints): CSSObject {
  return {
    ...paint(paints.rest),
    '&:hover': paint(paints.hover),
    '&:active': paint(paints.pressed),
    '&[aria-busy="true"]': paint(paints.rest),
    [DISABLED]: { ...paint(disabledPaint(theme)), cursor: 'default' },
  };
}

/** Ghost actions stay transparent when disabled, as in the Maker app's ghostAction. */
export function ghostDisabled(theme: Theme): CSSObject {
  return {
    [DISABLED]: {
      ...paint(disabledPaint(theme)),
      backgroundColor: 'transparent',
      cursor: 'default',
    },
  };
}
