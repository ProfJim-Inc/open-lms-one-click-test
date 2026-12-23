import { Children, isValidElement } from 'react';
import type { JSX } from 'react';
import { Reveal } from './Reveal';
import { RevealGroupRoot } from './Reveal.styles';
import type { RevealGroupProps } from './Reveal.types';

const DEFAULT_MAX_STEPS = 4;

/** Reveals each child in order, one stagger step apart, capped at `maxSteps`. */
export function RevealGroup({
  children,
  maxSteps = DEFAULT_MAX_STEPS,
  className,
}: RevealGroupProps): JSX.Element {
  return (
    <RevealGroupRoot className={className}>
      {Children.toArray(children).map((child, i) => (
        <Reveal
          key={isValidElement(child) && child.key !== null ? child.key : i}
          index={Math.min(i, maxSteps)}
        >
          {child}
        </Reveal>
      ))}
    </RevealGroupRoot>
  );
}
