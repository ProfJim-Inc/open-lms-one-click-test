import CircularProgress from '@mui/material/CircularProgress';
import { useState } from 'react';
import type { JSX } from 'react';
import { useReducedMotion } from '../../../hooks';
import { BAND_FILL, BandRoot, BandSpinner } from './MediaBand.styles';
import type { MediaBandProps, MediaBandStatus } from './MediaBand.types';
import { isVideoUrl } from './mediaKind';

/** Load state of the current src; a new src starts over, so one dead url cannot blank the next. */
function useLoadStatus(src: string | undefined) {
  const [status, setStatus] = useState<MediaBandStatus>('loading');
  const [loadingSrc, setLoadingSrc] = useState(src);
  if (src !== loadingSrc) {
    setLoadingSrc(src);
    setStatus('loading');
  }
  return [status, setStatus] as const;
}

interface BandMediaProps {
  src: string;
  poster?: string;
  still: boolean;
  onStatus: (status: MediaBandStatus) => void;
}

function BandMedia({ src, poster, still, onStatus }: BandMediaProps): JSX.Element {
  const ready = () => onStatus('ready');
  const failed = () => onStatus('failed');
  if (!isVideoUrl(src)) {
    return (
      <img src={src} alt="" aria-hidden="true" onLoad={ready} onError={failed} style={BAND_FILL} />
    );
  }
  return (
    <video
      src={src}
      poster={poster}
      autoPlay={!still}
      loop={!still}
      muted
      playsInline
      aria-hidden="true"
      preload="auto"
      onCanPlay={ready}
      onError={failed}
      style={BAND_FILL}
    />
  );
}

/**
 * The full-bleed band at the top of a card, decorative by contract. Media that fails to load is
 * removed rather than left painting a broken-file glyph.
 */
export function MediaBand(props: MediaBandProps): JSX.Element {
  const { src, poster, aspectRatio = '16 / 9', maxHeight, reducedMotion, style, ...rest } = props;
  const osReduced = useReducedMotion();
  const [status, setStatus] = useLoadStatus(src);
  const showMedia = src !== undefined && status !== 'failed';
  return (
    <BandRoot {...rest} style={{ aspectRatio, maxHeight, ...style }}>
      {showMedia ? (
        <BandMedia
          src={src}
          poster={poster}
          still={reducedMotion ?? osReduced}
          onStatus={setStatus}
        />
      ) : null}
      {showMedia && status === 'loading' ? (
        <BandSpinner>
          <CircularProgress size={28} color="inherit" aria-label="Loading media" />
        </BandSpinner>
      ) : null}
    </BandRoot>
  );
}
