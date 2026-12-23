import { useEffect, type RefObject } from 'react';

const ON_ITS_SIDE = '(orientation: landscape)';

/** Turning the phone moves the page around: a playing video is brought back whole into view. */
export function useInViewOnTurn(video: RefObject<HTMLVideoElement | null>): void {
  useEffect(() => {
    const turned = window.matchMedia(ON_ITS_SIDE);
    const reveal = (): void => {
      if (video.current?.paused === false) {
        video.current.scrollIntoView({ block: 'nearest' });
      }
    };
    turned.addEventListener('change', reveal);
    return () => turned.removeEventListener('change', reveal);
  }, [video]);
}
