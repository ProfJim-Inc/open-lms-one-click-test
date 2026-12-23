import { keyframes } from '@emotion/react';
import { styled } from '@mui/material/styles';

// Timings match the Maker boot splash this was ported from.
const spin = keyframes`to { transform: rotate(360deg); }`;
const appear = keyframes`from { opacity: 0; }`;
const breathe = keyframes`0%, 100% { transform: scale(1); } 50% { transform: scale(1.03); }`;
const ping = keyframes`
  0% { transform: scale(1); opacity: 0.7; border-width: 1.5px; }
  80% { opacity: 0; border-width: 0.5px; }
  100% { transform: scale(2.4); opacity: 0; border-width: 0.5px; }
`;
const draw = keyframes`
  0% { stroke-dashoffset: 1; fill-opacity: 0; stroke-opacity: 1; }
  18% { stroke-dashoffset: 0; fill-opacity: 0; stroke-opacity: 1; }
  28%, 88% { stroke-dashoffset: 0; fill-opacity: 1; stroke-opacity: 0; }
  100% { stroke-dashoffset: 0; fill-opacity: 0; stroke-opacity: 0; }
`;

const STILL = '@media (prefers-reduced-motion: reduce)';
// Style-only props stay off the DOM.
const own = (...keys: string[]) => ({ shouldForwardProp: (prop: string) => !keys.includes(prop) });
const centred = (size: number) => ({
  position: 'absolute' as const,
  left: '50%',
  top: '50%',
  width: size,
  height: size,
  margin: `${-size / 2}px 0 0 ${-size / 2}px`,
});

export const SplashRoot = styled('div')(({ theme }) => ({
  position: 'fixed',
  inset: 0,
  zIndex: theme.zIndex.modal,
  display: 'grid',
  placeItems: 'center',
  background: theme.maker.surface.page,
  backgroundImage: 'var(--maker-ground-image, none)',
  backgroundSize: '100% auto',
  animation: `${appear} 200ms ease-out var(--splash-delay, 0ms) both`,
}));

export const SplashStage = styled('div')({ position: 'relative', width: 320, height: 320 });

export const SplashGlow = styled('div')(({ theme }) => {
  const { glow, glowMid, glowEdge } = theme.maker.additive.splash;
  return {
    position: 'absolute',
    inset: 60,
    borderRadius: '50%',
    background: `radial-gradient(circle, ${glow} 0%, ${glowMid} 50%, ${glowEdge} 75%)`,
    filter: 'blur(6px)',
  };
});

export const SplashRing = styled(
  'svg',
  own('size', 'dash', 'spinS', 'reverse'),
)<{ size: number; dash: string; spinS: number; reverse: boolean }>(
  ({ theme, size, dash, spinS, reverse }) => ({
    ...centred(size),
    animation: `${spin} ${spinS}s linear infinite ${reverse ? 'reverse' : 'normal'}`,
    '& circle': {
      fill: 'none',
      stroke: theme.maker.additive.splash.ring,
      strokeWidth: 1,
      strokeDasharray: dash,
    },
    [STILL]: { animation: 'none' },
  }),
);

export const SplashOrbit = styled(
  'div',
  own('spinS', 'reverse'),
)<{ spinS: number; reverse: boolean }>(({ spinS, reverse }) => ({
  position: 'absolute',
  inset: 0,
  animation: `${spin} ${spinS}s linear infinite ${reverse ? 'reverse' : 'normal'}`,
  [STILL]: { animation: 'none' },
}));

export const SplashDot = styled(
  'span',
  own('radius', 'size', 'colour'),
)<{ radius: number; size: number; colour: string }>(({ radius, size, colour }) => ({
  position: 'absolute',
  top: '50%',
  left: `calc(50% + ${radius}px)`,
  width: size,
  height: size,
  margin: `${-size / 2}px 0 0 ${-size / 2}px`,
  borderRadius: '50%',
  background: colour,
  boxShadow: `0 0 12px ${colour}, 0 0 4px ${colour}`,
}));

export const SplashPing = styled('div')(({ theme }) => ({
  ...centred(100),
  borderRadius: '50%',
  border: `1.5px solid ${theme.maker.additive.splash.ping}`,
  animation: `${ping} 3.2s cubic-bezier(0.2, 0, 0, 1) infinite`,
  [STILL]: { animation: 'none', opacity: 0 },
}));

export const SplashMark = styled('svg')({
  ...centred(80),
  display: 'block',
  overflow: 'visible',
  animation: `${breathe} 4s ease-in-out 2.6s infinite`,
  '& path': {
    fillOpacity: 0,
    strokeWidth: 3,
    strokeLinejoin: 'round',
    strokeLinecap: 'round',
    strokeDasharray: '1 1',
    strokeDashoffset: 1,
    animation: `${draw} 5.6s cubic-bezier(0.4, 0, 0.2, 1) var(--draw-delay, 0s) infinite`,
  },
  [STILL]: {
    animation: 'none',
    '& path': { animation: 'none', fillOpacity: 1, strokeOpacity: 0, strokeDashoffset: 0 },
  },
});
