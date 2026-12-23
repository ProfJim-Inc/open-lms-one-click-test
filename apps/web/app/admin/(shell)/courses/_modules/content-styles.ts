'use client';

import { styled } from '@mui/material/styles';
import { SHORT_SCREEN } from '@open-lms/maker-ui';
import { PageStack } from '../../../_ui/parts';
import { BAR_BOTTOM, bleed, cardBar, SMALLEST, TINY } from '../_new/frame-styles';

// Room a browser leaves around a focused control, so that the bar never lies over it.
const CLEAR_OF_BAR = 100;

/** As wide as the step of a new course that shows the same thing. */
export const Page = styled(PageStack)(({ theme }) => {
  const { page, phoneBarHeight } = theme.maker.additive.shell;
  return {
    width: '100%',
    maxWidth: 920,
    marginInline: 'auto',
    '& :is(a, button, input, textarea)': { scrollMarginBlock: CLEAR_OF_BAR },
    [theme.breakpoints.down('sm')]: {
      gridTemplateRows: 'auto 1fr auto',
      minHeight: `calc(100dvh - ${page.phone.top + phoneBarHeight}px)`,
      marginBottom: -page.phone.bottom,
    },
  };
});

export const Body = styled('div')({
  display: 'grid',
  alignContent: 'start',
  gap: 20,
  minWidth: 0,
});

/** "Save changes" stays in sight, as a course can be many screens long. */
export const Bar = styled('div')(({ theme }) => ({
  ...cardBar(theme),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
  minWidth: 0,
  [theme.breakpoints.down('sm')]: {
    bottom: 0,
    ...bleed(theme.maker.additive.shell.page.phone.side),
    padding: `14px 20px ${BAR_BOTTOM}`,
    borderWidth: '1px 0 0',
    borderRadius: 0,
    '& > button': { flex: 1 },
  },
  [SMALLEST]: bleed(theme.maker.additive.shell.page.phone.sideSmall),
  [SHORT_SCREEN]: { paddingBlock: 6 },
  [TINY]: { position: 'static' },
}));

/** Both take focus from a script only, so there is nothing to outline. */
export const Title = styled('span')({ '&:focus': { outline: 'none' } });
export const Alert = styled('div')({ '&:focus': { outline: 'none' } });
