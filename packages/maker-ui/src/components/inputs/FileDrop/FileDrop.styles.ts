import { styled } from '@mui/material/styles';
import { quick } from '../../internal';

export const DropGroup = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xs,
  minWidth: 0,
}));

// v14 `.drop`: dashed bold edge, teal ink, dragover fill.
export const DropZone = styled('div')(({ theme }) => {
  const { border, corner, input, scale, space } = theme.maker;
  return {
    ...theme.typography.buttonSm,
    display: 'grid',
    justifyItems: 'center',
    alignContent: 'center',
    gap: space.xs,
    minHeight: input.size.uploadTile,
    padding: space.md,
    boxSizing: 'border-box',
    border: `1.5px dashed ${border.bold}`,
    borderRadius: corner.controlMd,
    color: scale.teal['700'],
    textAlign: 'center',
    cursor: 'pointer',
    minWidth: 0,
    transition: quick(theme, ['background-color', 'border-color']),
    '&:hover, &[data-over="true"]': {
      background: input.color.dragoverFill,
      borderColor: border.selected,
    },
    '&[data-invalid="true"]': { borderColor: border.danger },
    '&[data-disabled="true"]': {
      cursor: 'default',
      color: input.color.disabledText,
      background: input.color.disabledFill,
      borderColor: border.default,
    },
  };
});

export const DropIcon = styled('span')(({ theme }) => ({
  display: 'inline-flex',
  color: theme.maker.input.color.icon,
}));

// Selected file: thumbnail slot, name over size, Remove.
export const FileRow = styled('div')(({ theme }) => {
  const { surface, border, corner, space } = theme.maker;
  return {
    display: 'grid',
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    alignItems: 'center',
    gap: space.sm,
    padding: space.xs,
    borderRadius: corner.controlMd,
    background: surface.card,
    boxShadow: `inset 0 0 0 1px ${border.default}`,
    minWidth: 0,
  };
});

export const FileThumb = styled('div')(({ theme }) => {
  const side = theme.maker.controlHeight.md;
  return {
    display: 'grid',
    placeItems: 'center',
    width: side,
    height: side,
    overflow: 'hidden',
    borderRadius: theme.maker.corner.controlSm,
    background: theme.maker.surface.inset,
    color: theme.maker.input.color.icon,
    '& img': { width: '100%', height: '100%', objectFit: 'cover' },
  };
});

export const FileMeta = styled('div')({ display: 'grid', minWidth: 0 });

export const FileName = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  fontWeight: theme.typography.label.fontWeight,
  color: theme.maker.text.primary,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
}));

export const FileSize = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  color: theme.maker.text.secondary,
  fontVariantNumeric: 'tabular-nums',
}));
