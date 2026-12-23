import { styled } from '@mui/material/styles';
import type { NoticeTone } from './Notice.types';

const BAR_WIDTH = 3;

// v14 `.msg`: tinted panel, 3px bar on the leading edge, icon and bold lead in the tone's ink.
export const NoticeRoot = styled('div', {
  shouldForwardProp: (prop) => prop !== 'tone',
})<{ tone: NoticeTone }>(({ theme, tone }) => {
  const { bg, bar } = theme.maker.additive.notice[tone];
  const { space, corner, text } = theme.maker;
  return {
    ...theme.typography.bodySm,
    position: 'relative',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: `${space.md}px ${space.xs + 2}px`,
    padding: `14px ${space.sm}px 14px ${space.sm + BAR_WIDTH + 4}px`,
    borderRadius: corner.default,
    overflow: 'hidden',
    background: bg,
    color: text.secondary,
    minWidth: 0,
    '&::before': {
      content: '""',
      position: 'absolute',
      insetBlock: 0,
      insetInlineStart: 0,
      width: BAR_WIDTH,
      background: bar,
    },
    '& b': { color: text.primary, fontWeight: theme.typography.fontWeightMedium },
  };
});

export const NoticeIcon = styled('span', {
  shouldForwardProp: (prop) => prop !== 'tone',
})<{ tone: NoticeTone }>(({ theme, tone }) => ({
  display: 'inline-flex',
  flex: 'none',
  marginTop: 1,
  color: theme.maker.additive.notice[tone].bar,
  '& svg': { width: theme.maker.iconSize.sm, height: theme.maker.iconSize.sm },
}));

// With less than this beside it, the action goes under the text instead of squeezing it.
export const NoticeText = styled('span')({ flex: '1 1 200px', minWidth: 0 });

export const NoticeAction = styled('span')({ flex: 'none', marginBlock: -6 });
