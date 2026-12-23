import { keyframes } from '@emotion/react';
import { motionRise } from '../motion.tokens';

/** Fade in while rising `motionRise` px: content new to the page (Reveal, page enter). */
export const riseIn = keyframes`
  from { opacity: 0; transform: translateY(${motionRise}px); }
`;

/** Fade in place: content replacing its same-shaped skeleton, so nothing moves or overflows. */
export const fadeIn = keyframes`
  from { opacity: 0; }
`;
