import type { JSX } from 'react';
import { motionStagger } from '../motion.tokens';
import { useMotionReduced } from '../shared/MotionPreference';
import { RevealRoot } from './Reveal.styles';
import type { RevealProps } from './Reveal.types';

/** Fade plus a small rise when the content mounts; `index` staggers siblings. */
export function Reveal({ children, index = 0, className }: RevealProps): JSX.Element {
  const reduced = useMotionReduced();
  const style = reduced ? undefined : { animationDelay: `${index * motionStagger}ms` };
  return (
    <RevealRoot
      className={className}
      data-maker-reveal=""
      data-motion={reduced ? 'static' : 'reveal'}
      style={style}
    >
      {children}
    </RevealRoot>
  );
}
