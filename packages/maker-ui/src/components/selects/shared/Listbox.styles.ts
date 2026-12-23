import { styled } from '@mui/material/styles';

// v14 `.lb`: 4px pad, 2px gaps, scrolls past 320px.
export const ListRoot = styled('ul')(({ theme }) => ({
  display: 'grid',
  alignContent: 'start',
  gap: 2,
  minHeight: 0,
  maxHeight: 320,
  margin: 0,
  padding: theme.maker.input.spacing.popoverPadding,
  overflowY: 'auto',
  listStyle: 'none',
  outline: 'none',
  scrollbarWidth: 'thin',
}));

// v14 `.lb [role="option"]`: 40px rows; hover wash; selected teal with a check.
export const OptionRow = styled('li')(({ theme }) => {
  const { input, surface, text, space } = theme.maker;
  return {
    ...theme.typography.bodySm,
    display: 'flex',
    alignItems: 'center',
    gap: space.xs + 2,
    minHeight: input.size.optionHeight,
    padding: `${space.xxs}px ${space.xs + 2}px ${space.xxs}px ${space.sm}px`,
    borderRadius: input.radius.item,
    boxSizing: 'border-box',
    color: text.primary,
    cursor: 'pointer',
    overflowWrap: 'anywhere',
    '&[data-active="true"]': { background: input.color.optionHover },
    '&[aria-selected="true"]': {
      background: input.color.optionSelected,
      color: input.color.optionSelectedText,
      fontWeight: theme.typography.fontWeightMedium,
    },
    '&[aria-selected="true"][data-active="true"]': {
      background: `linear-gradient(${surface.tertiaryHover}, ${surface.tertiaryHover}), ${input.color.optionSelectedFlat}`,
    },
    '&[aria-disabled="true"]': { color: input.color.disabledText, cursor: 'default' },
  };
});

export const OptionText = styled('span')({ display: 'grid', flex: 1, minWidth: 0 });

// v15 `.pm-picker-avatar`: a 40px rounded picture before the text, cropped to fill.
export const OptionImage = styled('span')(({ theme }) => ({
  flex: '0 0 40px',
  width: 40,
  height: 40,
  marginRight: theme.maker.space.xxs,
  borderRadius: theme.maker.corner.controlMd,
  overflow: 'hidden',
  background: theme.maker.scale.paper['300'],
  '& img': { display: 'block', width: '100%', height: '100%', objectFit: 'cover' },
}));

export const OptionDescription = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  color: theme.maker.text.secondary,
  fontWeight: theme.typography.fontWeightRegular,
}));

export const OptionCheck = styled('span')({
  display: 'inline-flex',
  flex: 'none',
  marginLeft: 'auto',
  visibility: 'hidden',
  '[aria-selected="true"] > &': { visibility: 'visible' },
});

// v14 `.pm-picker-empty`.
export const ListNote = styled('div')(({ theme }) => ({
  ...theme.typography.bodySm,
  padding: theme.maker.space.lg,
  textAlign: 'center',
  color: theme.maker.text.secondary,
}));
