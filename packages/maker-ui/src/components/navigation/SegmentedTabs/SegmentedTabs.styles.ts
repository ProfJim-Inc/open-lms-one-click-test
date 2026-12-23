import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { IconButton } from '../../actions/IconButton';
import { focusRing, quick, resetButton, touchTarget } from '../../internal';

/** Room for the focus ring between the scroll box's edge and its pills. */
function ringPad(theme: Theme): number {
  return theme.maker.focusRing.width + theme.maker.focusRing.offset;
}

/** Px an arrow and its gap cover at an end of the scroll box: the fade ends and a revealed pill stops here. */
export function arrowZone(theme: Theme): number {
  const { controlHeight, space } = theme.maker;
  return ringPad(theme) + controlHeight.sm + space.xs;
}

// Clear under the arrow's outer half, opaque from the zone's end; only on a side with more pills.
function edgeFade(theme: Theme, start: boolean, end: boolean): CSSObject {
  const solid = arrowZone(theme);
  const clear = ringPad(theme) + theme.maker.controlHeight.sm / 2;
  const from = start ? `transparent ${clear}px, black ${solid}px` : 'black 0';
  const to = end
    ? `black calc(100% - ${solid}px), transparent calc(100% - ${clear}px)`
    : 'black 100%';
  return { maskImage: `linear-gradient(to right, ${from}, ${to})` };
}

// Holds the arrows over the row's ends, so the row and its pills never move when one appears.
export const TabsRow = styled('div')({
  position: 'relative',
  display: 'flow-root',
  minWidth: 0,
  isolation: 'isolate',
});

// v14 `.chips`: one row that scrolls sideways when narrow instead of widening the page.
// The 4px pad keeps the focus ring inside the scroll box; the negative margin keeps alignment.
export const TabList = styled('div')(({ theme }) => {
  const pad = ringPad(theme);
  return {
    display: 'flex',
    flexWrap: 'nowrap',
    gap: theme.maker.space.xs,
    minWidth: 0,
    maxWidth: `calc(100% + ${pad * 2}px)`,
    margin: -pad,
    padding: pad,
    overflowX: 'auto',
    scrollbarWidth: 'none',
    '&::-webkit-scrollbar': { display: 'none' },
    overscrollBehaviorX: 'contain',
    '[data-more="start"] > &': edgeFade(theme, true, false),
    '[data-more="end"] > &': edgeFade(theme, false, true),
    '[data-more="both"] > &': edgeFade(theme, true, true),
    '&[data-variant="segmented"]': segmentedTrack(theme),
  };
});

// Round secondary action (v14 scroll arrow). Raised: the masked row is a stacking context that
// would otherwise paint over the arrow before it.
export const ScrollArrow = styled(IconButton)(({ theme }) => ({
  position: 'absolute',
  top: '50%',
  zIndex: 1,
  borderRadius: theme.maker.corner.pill,
  transform: 'translateY(-50%)',
  '&[data-side="start"]': { left: 0 },
  '&[data-side="end"]': { right: 0 },
}));

// v15 `.ow-source-tabs`: equal columns on an inset track; never scrolls, labels wrap if narrow.
function segmentedTrack(theme: Theme) {
  const { space, corner, surface } = theme.maker;
  return {
    display: 'grid',
    gridAutoFlow: 'column',
    gridAutoColumns: 'minmax(0, 1fr)',
    gap: space.xxs,
    margin: 0,
    maxWidth: '100%',
    padding: space.xxs,
    overflowX: 'visible',
    borderRadius: corner.container - 4,
    background: surface.inset,
  };
}

// Restates selected and disabled: this rule's selector outranks the pill's own state rules.
function segmentedOption(theme: Theme) {
  const { space, corner, text, surface, border, input } = theme.maker;
  return {
    justifyContent: 'center',
    height: 'auto',
    minHeight: theme.maker.chip.reference.height + space.xs,
    padding: `${space.xs}px ${space.xs}px`,
    borderRadius: corner.container - 7,
    background: 'transparent',
    boxShadow: 'none',
    color: text.secondary,
    whiteSpace: 'normal',
    textAlign: 'center',
    // v15 `.ow-source-tabs button:hover`: teal text; selected and disabled below keep their own.
    '&:hover': { background: 'transparent', color: text.link },
    '&[aria-selected="true"]': {
      paddingLeft: space.xs,
      background: surface.selectedSubtle,
      boxShadow: `inset 0 0 0 1px ${border.selected}`,
      color: input.color.optionSelectedText,
    },
    '&[aria-disabled="true"]': { background: 'transparent', color: input.color.disabledText },
  } as const;
}

// v14 `.chip`: 32px pill, sheen fill, bold edge; selected is teal on the selected-subtle fill.
export const TabPill = styled('button')(({ theme }) => {
  const { chip, text, border, surface, input, corner, space } = theme.maker;
  return {
    ...resetButton,
    ...theme.typography.chip,
    ...touchTarget(chip.reference.height),
    display: 'inline-flex',
    alignItems: 'center',
    flex: 'none',
    gap: space.xxs + 2,
    height: chip.reference.height,
    padding: `0 ${space.sm}px`,
    borderRadius: corner.pill,
    background: chip.reference.fill,
    boxShadow: `inset 0 0 0 1px ${chip.reference.border}`,
    color: text.primary,
    textDecoration: 'none',
    whiteSpace: 'nowrap',
    transition: quick(theme, ['background', 'box-shadow', 'color']),
    '&:hover': { background: input.color.optionHover },
    '&[aria-selected="true"]': {
      background: surface.selectedSubtle,
      boxShadow: `inset 0 0 0 1px ${border.selected}`,
      color: input.color.optionSelectedText,
      paddingLeft: space.sm - 2,
    },
    '&[aria-disabled="true"]': {
      background: input.color.disabledFill,
      boxShadow: 'none',
      color: input.color.disabledText,
      cursor: 'default',
    },
    '&:focus-visible': focusRing(theme),
    '[data-variant="segmented"] > &': segmentedOption(theme),
  };
});

export const TabCount = styled('span')(({ theme }) => ({
  color: theme.maker.text.secondary,
  fontVariantNumeric: 'tabular-nums',
  '[aria-selected="true"] > &': { color: theme.maker.input.color.optionSelectedText },
  '[aria-disabled="true"] > &': { color: 'inherit' },
}));
