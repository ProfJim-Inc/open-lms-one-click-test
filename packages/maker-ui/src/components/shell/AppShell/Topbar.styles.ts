import { styled } from '@mui/material/styles';
import { SHORT_SCREEN } from '../../../theme/tokens/additive/breakpoints';
import { safeSide } from './shellMedia';

const PHONE = '&[data-layout="phone"]';
const ON_PHONE = '[data-layout="phone"] &';

// Desktop: a light strip above main. Phone: v14 `.topbar`, the sticky teal bar; on a short screen
// it scrolls away, since a pinned bar would take an eighth of the height for good.
export const TopbarRoot = styled('header')(({ theme }) => {
  const { space, additive } = theme.maker;
  const { topbarHeight, phoneBarHeight, phoneBarHeightShort, frame, gutter } = additive.shell;
  const barHeight = (height: number): string => `calc(${height}px + env(safe-area-inset-top))`;
  return {
    gridArea: 'top',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: `${space.sm}px ${space.md}px`,
    minWidth: 0,
    minHeight: topbarHeight,
    padding: `${frame}px ${gutter} 0`,
    boxSizing: 'border-box',
    [PHONE]: {
      position: 'sticky',
      top: 0,
      zIndex: theme.zIndex.appBar,
      flexWrap: 'nowrap',
      gap: space.xs,
      minHeight: barHeight(phoneBarHeight),
      padding: `env(safe-area-inset-top) ${safeSide('right', space.sm)} 0 ${safeSide('left', space.sm)}`,
      background: `linear-gradient(180deg, ${additive.shell.rail.barTop}, ${additive.shell.rail.barBottom})`,
      color: additive.shell.onRail,
      [SHORT_SCREEN]: { position: 'static', minHeight: barHeight(phoneBarHeightShort) },
    },
  };
});

export const TitleSlot = styled('div')(({ theme }) => ({
  ...theme.typography.label,
  flex: '1 1 160px',
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: theme.maker.text.secondary,
  [ON_PHONE]: {
    ...theme.typography.body,
    flexBasis: 'auto',
    fontWeight: 500,
    color: theme.maker.additive.shell.onRail,
  },
}));

// Wraps under the title before it gets too narrow to type in.
export const SearchSlot = styled('div')({
  flex: '0 1 360px',
  minWidth: 'min(200px, 100%)',
});

export const ToolSlot = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  flex: 'none',
}));

// Phone: search and actions move to a row under the teal bar.
export const PhoneTools = styled('div')(({ theme }) => {
  const { space } = theme.maker;
  return {
    gridArea: 'tools',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.xs,
    minWidth: 0,
    padding: `${space.sm}px ${space.md}px 0`,
    '& > *': { minWidth: 0 },
    '& > :first-of-type': { flex: '1 1 100%' },
  };
});
