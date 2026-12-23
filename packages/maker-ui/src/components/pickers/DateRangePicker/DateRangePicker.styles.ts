import { styled } from '@mui/material/styles';
import { activeFilterLook, fieldSurface, focusRing, quick, resetButton } from '../../internal';

const PHONE = '@media (max-width: 680px)';

// v14 `.msel.dr`: a 40px Maker field with the calendar icon first and a turning chevron.
export const Trigger = styled('button')(({ theme }) => {
  const { input, border, ring, controlHeight, space, iconSize } = theme.maker;
  const open = {
    background: input.color.fill,
    boxShadow: `inset 0 0 0 1px ${border.focused}, ${ring.focused}`,
  };
  return {
    ...resetButton,
    ...fieldSurface(theme, '&:focus-visible'),
    ...theme.typography.bodySm,
    lineHeight: 1,
    boxSizing: 'border-box',
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs + 2,
    height: controlHeight.md,
    minWidth: 132,
    maxWidth: '100%',
    padding: `0 ${space.xs + 2}px 0 ${space.sm}px`,
    whiteSpace: 'nowrap',
    '&[aria-expanded="true"]': open,
    '& svg': { flex: 'none', color: input.color.icon, width: iconSize.sm, height: iconSize.sm },
    ...activeFilterLook(theme),
    '& [data-chevron]': { display: 'inline-flex', transition: quick(theme, ['transform']) },
    '&[aria-expanded="true"] [data-chevron]': { transform: 'rotate(180deg)' },
    '&:disabled': { cursor: 'not-allowed' },
  };
});

export const TriggerValue = styled('span')(({ theme }) => ({
  flex: 1,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  textAlign: 'left',
  fontVariantNumeric: 'tabular-nums',
  '&[data-empty="true"]': { color: theme.maker.input.color.placeholder },
}));

// v14 `.drp`: presets column beside the month; stacked on phones.
export const PanelLayout = styled('div')({
  display: 'grid',
  gridTemplateColumns: '148px 304px',
  [PHONE]: { gridTemplateColumns: 'minmax(0, 1fr)', width: 'calc(100vw - 18px)', maxWidth: 360 },
});

// v14 `.dr-presets`.
export const PresetList = styled('div')(({ theme }) => {
  const { space, border, surface, corner } = theme.maker;
  return {
    display: 'grid',
    alignContent: 'start',
    gap: 2,
    padding: space.xs,
    borderRight: `1px solid ${border.default}`,
    background: surface.card,
    borderRadius: `${corner.overlay}px 0 0 0`,
    [PHONE]: {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      borderRight: 0,
      borderBottom: `1px solid ${border.default}`,
      borderRadius: `${corner.overlay}px ${corner.overlay}px 0 0`,
    },
  };
});

export const PresetChip = styled('button')(({ theme }) => {
  const { input, corner, text } = theme.maker;
  return {
    ...resetButton,
    ...theme.typography.caption,
    boxSizing: 'border-box',
    height: 34,
    padding: '0 10px',
    borderRadius: corner.controlSm,
    textAlign: 'left',
    color: text.primary,
    '&:hover': { background: input.color.optionHover },
    '&[aria-pressed="true"]': {
      background: input.color.optionSelected,
      color: input.color.optionSelectedText,
      fontWeight: theme.typography.label.fontWeight,
    },
    '&:focus-visible': { ...focusRing(theme), outlineOffset: -2 },
  };
});

// v14 `.dr-main` / `.cal`.
export const PanelMain = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xs,
  alignContent: 'start',
  minWidth: 0,
  padding: `${theme.maker.space.sm}px ${theme.maker.space.md}px ${theme.maker.space.xs}px`,
}));

export const PanelHint = styled('p')(({ theme }) => ({
  ...theme.typography.fieldHelper,
  margin: 0,
  color: theme.maker.input.color.optionSelectedText,
}));

// v14 `.dr-foot`.
export const PanelFoot = styled('div')(({ theme }) => {
  const { space, border, text } = theme.maker;
  return {
    ...theme.typography.caption,
    gridColumn: '1 / -1',
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.xs,
    padding: `10px ${space.sm}px 10px ${space.md}px`,
    borderTop: `1px solid ${border.default}`,
    color: text.secondary,
    fontVariantNumeric: 'tabular-nums',
  };
});

export const FootActions = styled('span')(({ theme }) => ({
  display: 'flex',
  gap: theme.maker.space.xs,
  marginLeft: 'auto',
}));
