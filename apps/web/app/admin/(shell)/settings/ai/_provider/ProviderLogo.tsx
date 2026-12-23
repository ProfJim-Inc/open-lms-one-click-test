import type { AiProviderId } from '@open-lms/contracts';
import { useId, type JSX } from 'react';
import { MARKS, type Fade } from './provider-marks';

const SIZE = 24;

function Gradient({ id, fade }: { id: string; fade: Fade }): JSX.Element {
  const [x1, y1, x2, y2] = fade.line;
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
      {fade.stops.map(([offset, color, opacity]) => (
        <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
      ))}
    </linearGradient>
  );
}

/** The provider's own mark. Its name is always written beside it. */
export function ProviderLogo({ provider }: { provider: AiProviderId }): JSX.Element {
  const base = useId();
  const layers = MARKS[provider].map((layer, index) => ({ ...layer, id: `${base}-${index}` }));
  return (
    // A style, because lists size the icons they are given.
    <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: SIZE, height: SIZE, flex: 'none' }}>
      <defs>
        {layers.map(({ id, fill }) =>
          typeof fill === 'string' ? null : <Gradient key={id} id={id} fade={fill} />,
        )}
      </defs>
      {layers.map(({ id, fill, path }) => (
        <path
          key={id}
          d={path}
          fillRule="evenodd"
          fill={typeof fill === 'string' ? fill : `url(#${id})`}
        />
      ))}
    </svg>
  );
}
