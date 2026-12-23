import Popper from '@mui/material/Popper';
import { styled, useTheme } from '@mui/material/styles';
import { useEffect, useRef } from 'react';
import type { FocusEvent, JSX, KeyboardEvent, ReactNode, RefObject } from 'react';
import { useMotionReduced } from '../../../motion/shared/MotionPreference';
import { useLayer } from '../../internal';
import { fitPopover, isCramped } from './popoverFit';
import type { TriggerSpace } from './popoverFit';

// v14 `.pm-picker` height cap when there is room.
const PAPER_MAX_HEIGHT = 390;

// v14 `.lb` / `.pm-picker`: overlay paper, hairline edge, popover shadow, quick drop-in.
const Paper = styled('div')(({ theme }) => {
  const { surface, border, input, shadows, motion } = theme.maker;
  return {
    display: 'flex',
    flexDirection: 'column',
    maxHeight: `min(${PAPER_MAX_HEIGHT}px, calc(100vh - ${theme.maker.space.xl}px))`,
    overflow: 'hidden',
    boxSizing: 'border-box',
    background: surface.overlay,
    border: `1px solid ${border.default}`,
    borderRadius: input.radius.popover,
    boxShadow: shadows.popover,
    '@keyframes makerSelectIn': { from: { opacity: 0, transform: 'translateY(-4px)' } },
    '&[data-motion="on"]': {
      animation: `makerSelectIn ${motion.duration.quick}ms ${motion.easing.standard}`,
    },
  };
});

const MODIFIERS = [
  { name: 'offset', options: { offset: [0, 6] } },
  { name: 'flip', options: { padding: 8 } },
  { name: 'preventOverflow', options: { padding: 8 } },
];
// With no room on either side, the paper slides over its trigger to stay whole on screen.
const OVER_TRIGGER = [
  ...MODIFIERS.slice(0, 2),
  { name: 'preventOverflow', options: { padding: 8, altAxis: true, tether: false } },
];

export interface SelectPopoverProps {
  open: boolean;
  anchor: RefObject<HTMLElement | null>;
  /** Paper width in px. */
  width: number;
  /** Room around the trigger; the paper opens on the side that fits and caps its height to it. */
  space: TriggerSpace;
  /** Closes on a press outside the trigger and the paper. */
  onDismiss: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  onBlur?: (event: FocusEvent<HTMLDivElement>) => void;
  children: ReactNode;
}

function useOutsidePress(
  open: boolean,
  inside: RefObject<HTMLElement | null>[],
  onPress: () => void,
) {
  const latest = useRef(onPress);
  latest.current = onPress;
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onDown = (event: MouseEvent): void => {
      const target = event.target as Node;
      if (!inside.some((ref) => ref.current?.contains(target))) {
        latest.current();
      }
    };
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [open, inside]);
}

/** The floating paper under a select trigger; opens above when that side is roomier and never runs off screen. */
export function SelectPopover(props: SelectPopoverProps): JSX.Element {
  const { open, anchor, width, onDismiss, onKeyDown, onBlur, children } = props;
  const fit = fitPopover(props.space, PAPER_MAX_HEIGHT);
  const theme = useTheme();
  const reduced = useMotionReduced();
  const paper = useRef<HTMLDivElement>(null);
  const inside = useRef([anchor, paper]).current;
  useOutsidePress(open, inside, onDismiss);
  // A layer while open, so a Dialog underneath lets focus into the paper (its search field).
  useLayer(open);
  return (
    <Popper
      role="presentation"
      open={open}
      anchorEl={anchor.current}
      placement={fit.placement}
      modifiers={isCramped(props.space, PAPER_MAX_HEIGHT) ? OVER_TRIGGER : MODIFIERS}
      style={{ zIndex: theme.zIndex.modal + 1 }}
    >
      <Paper
        ref={paper}
        style={{ width, maxHeight: fit.maxHeight }}
        data-motion={reduced ? 'off' : 'on'}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      >
        {children}
      </Paper>
    </Popper>
  );
}
