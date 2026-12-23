import { appScale } from './appScale';
import { extraStep } from './design';

const { earth, neutral, teal } = appScale;

// The final flow's flat card, edged with its `--glass-line`: no shadow in any variant.
export const card = {
  // Its `--glass` as drawn over the page colour, but solid: a backdrop blur made scrolling slow.
  surface: 'linear-gradient(150deg, #FEFDFB, #FDFAF4)',
  surfaceHover: earth[75],
  surfacePressed: earth[100],
  edge: 'rgba(30, 124, 138, 0.18)',
  edgeHover: teal[600],
  edgeFocus: teal[400],
  corner: extraStep.corner.panel,
  focusRing: `0px 0px 0px 3px ${teal[50]}`,
  media: {
    hoverFilter: 'brightness(0.92)',
    disabledOpacity: 0.5,
    transition: 'filter 0.2s ease',
  },
  contentPaddingBottom: 20,
  iconTile: { fill: teal[25], ink: teal[600] },
  mediaBand: { fill: earth[50], spinner: neutral[500] },
} as const;
