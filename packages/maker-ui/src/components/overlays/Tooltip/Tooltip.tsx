import { useTheme } from '@mui/material/styles';
import { cloneElement, useId, useState } from 'react';
import type { JSX } from 'react';
import { useMotionReduced } from '../../../motion/shared/MotionPreference';
import { TooltipArrow, TooltipBubble, TooltipPopper } from './Tooltip.styles';
import type { TooltipChildProps, TooltipProps } from './Tooltip.types';
import { isKeyboardFocus, useTooltip } from './useTooltip';
import type { TooltipState } from './useTooltip';

function joinIds(...ids: readonly (string | undefined)[]): string | undefined {
  const joined = ids.filter(Boolean).join(' ');
  return joined === '' ? undefined : joined;
}

// The child's own handlers run first, then the tooltip's.
function childProps(own: TooltipChildProps, tip: TooltipState, id: string): TooltipChildProps {
  return {
    'aria-describedby': joinIds(own['aria-describedby'], tip.open ? id : undefined),
    onMouseEnter: (event) => {
      own.onMouseEnter?.(event);
      tip.schedule(event.currentTarget);
    },
    onMouseLeave: (event) => {
      own.onMouseLeave?.(event);
      tip.leave();
    },
    onFocus: (event) => {
      own.onFocus?.(event);
      if (isKeyboardFocus(event.currentTarget)) {
        tip.show(event.currentTarget);
      }
    },
    onBlur: (event) => {
      own.onBlur?.(event);
      tip.hide();
    },
  };
}

interface BubbleProps {
  id: string;
  title: TooltipProps['title'];
  placement: NonNullable<TooltipProps['placement']>;
  tip: TooltipState;
}

function Bubble({ id, title, placement, tip }: BubbleProps): JSX.Element {
  const reduced = useMotionReduced();
  const [arrow, setArrow] = useState<HTMLSpanElement | null>(null);
  return (
    <TooltipPopper
      role="presentation"
      open={tip.open}
      anchorEl={tip.anchor}
      placement={placement}
      modifiers={[
        { name: 'offset', options: { offset: [0, 8] } },
        { name: 'arrow', enabled: arrow !== null, options: { element: arrow } },
      ]}
    >
      <TooltipBubble
        id={id}
        role="tooltip"
        data-motion={reduced ? 'reduced' : undefined}
        onMouseEnter={tip.stay}
        onMouseLeave={tip.leave}
      >
        {title}
        <TooltipArrow ref={setArrow} data-tooltip-arrow aria-hidden="true" />
      </TooltipBubble>
    </TooltipPopper>
  );
}

/** Maker tooltip (v14 `.maker-tooltip`): hover after a delay, keyboard focus at once, Escape hides. */
export function Tooltip({
  title,
  children,
  placement = 'bottom',
  delay,
  disabled,
}: TooltipProps): JSX.Element {
  const theme = useTheme();
  const id = useId();
  const tip = useTooltip(delay ?? theme.maker.motion.delay.tooltip);
  if (disabled) {
    return children;
  }
  return (
    <>
      {cloneElement(children, childProps(children.props, tip, id))}
      <Bubble id={id} title={title} placement={placement} tip={tip} />
    </>
  );
}
