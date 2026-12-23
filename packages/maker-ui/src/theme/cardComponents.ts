import { cardActionAreaClasses } from '@mui/material/CardActionArea';
import { cardMediaClasses } from '@mui/material/CardMedia';
import type { Components, Theme } from '@mui/material/styles';
import type { MakerAdditiveTokens, MakerTokens } from './tokens';

type CardComponents = Pick<
  Components<Theme>,
  'MuiCard' | 'MuiCardMedia' | 'MuiCardContent' | 'MuiCardActionArea'
>;

const AREA = `.${cardActionAreaClasses.root}`;
const MEDIA = `& .${cardMediaClasses.root}`;

function cardRoot(t: MakerTokens, card: MakerAdditiveTokens['card']) {
  return {
    borderRadius: card.corner,
    backgroundColor: 'transparent',
    backgroundImage: card.surface,
    border: `${t.borderWidth.default}px solid ${card.edge}`,
    boxShadow: 'none',
    [`&:has(${AREA}:hover)`]: { borderColor: card.edgeHover },
    [`&:has(${AREA}:focus-visible)`]: { borderColor: card.edgeFocus, boxShadow: card.focusRing },
  };
}

function actionAreaRoot(card: MakerAdditiveTokens['card']) {
  return {
    borderRadius: 'inherit',
    [`& .${cardActionAreaClasses.focusHighlight}`]: { background: 'transparent' },
    [MEDIA]: { transition: card.media.transition },
    '&:hover': {
      backgroundColor: card.surfaceHover,
      [MEDIA]: { filter: card.media.hoverFilter },
    },
    '&:focus-visible': { backgroundColor: 'transparent' },
    '&:active': { backgroundColor: card.surfacePressed },
    '&.Mui-disabled': { [MEDIA]: { opacity: card.media.disabledOpacity } },
    '@media (prefers-reduced-motion: reduce)': { [MEDIA]: { transition: 'none' } },
  };
}

/**
 * The final flow's flat card. Every variant (`outlined` by default, `inset`, `raised`, `elevated`)
 * draws the same. A card that holds a CardActionArea shows its hover and focus itself.
 */
export function makerCardComponents(t: MakerTokens, additive: MakerAdditiveTokens): CardComponents {
  const { card } = additive;
  return {
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: cardRoot(t, card) },
    },
    MuiCardMedia: {
      styleOverrides: {
        root: {
          borderRadius: t.corner.container,
          // 4px inset from the card edge; MUI sets width 100% on img, so the margins come off it.
          margin: t.space.xxs,
          width: `calc(100% - ${t.space.xs}px)`,
        },
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: {
          display: 'flex',
          flexDirection: 'column',
          gap: t.space.xxs,
          padding: `${t.space.md}px ${t.space.md}px ${card.contentPaddingBottom}px`,
          '&:last-child': { paddingBottom: card.contentPaddingBottom },
        },
      },
    },
    MuiCardActionArea: { styleOverrides: { root: actionAreaRoot(card) } },
  };
}
