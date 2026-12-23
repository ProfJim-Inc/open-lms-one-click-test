'use client';

import { styled, type CSSObject, type Theme } from '@mui/material/styles';
import { Notice } from '@open-lms/maker-ui';
import { StateBody, StateRoot, StateTitle } from '../../admin/_ui/StateCard.styles';

/** An email address or an organisation's name can be one long word. */
export const Wrap = styled('span')(({ theme }) => ({
  color: theme.maker.text.primary,
  fontWeight: theme.typography.fontWeightMedium,
  overflowWrap: 'anywhere',
}));

/** The icon and whose page it is, centred above the card's text as the sign-in page has its logo. */
export const Top = styled('div')(({ theme }) => ({
  justifySelf: 'stretch',
  display: 'grid',
  justifyItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
  textAlign: 'center',
  overflowWrap: 'anywhere',
}));

// The card is shared with pages that keep their text at the start: here it is centred, all of it.
const CENTRED = { justifySelf: 'stretch', textAlign: 'center' } as const;

export const Title = styled(StateTitle)(CENTRED);

export const Lead = styled(StateBody)(CENTRED);

const PHONE = 'sm';

/** A card's one button: centred at its own width, and on a phone as wide as the card and a thumb tall. */
const oneButton = (theme: Theme): CSSObject => ({
  justifySelf: 'stretch',
  display: 'grid',
  justifyItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
  [theme.breakpoints.down(PHONE)]: {
    '& button': { width: '100%', height: theme.maker.controlHeight.lg },
  },
});

export const Action = styled('div')(({ theme }) => oneButton(theme));

/** The same, for a button that is a form of its own. */
export const ActionForm = styled('form')(({ theme }) => oneButton(theme));

export const CardAction = styled(Action)(({ theme }) => ({ marginTop: theme.maker.space.xs }));

/** The fields fill the card, and what belongs to a field stays at the start of it. */
export const Fields = styled('form')(({ theme }) => ({
  justifySelf: 'stretch',
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
  marginTop: theme.maker.space.xs,
  textAlign: 'start',
}));

export const FormFoot = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
  // When it is brought into view, the card's own edge comes with it.
  scrollMarginBlock: theme.maker.space.xl,
}));

/** A problem that is no field's fault belongs to the whole form, so it is centred like the card. */
export const Problem = styled(Notice)(({ theme }) => ({
  textAlign: 'center',
  // Beside the button the message would be a few words wide.
  [theme.breakpoints.down(PHONE)]: {
    flexDirection: 'column',
    alignItems: 'stretch',
    // The notice pulls its button up to sit level with the first line; under the text it must not.
    '& > :last-child': { marginBlock: 0 },
  },
}));

// A phone on its side, or a low laptop window: too short for the text above two fields.
const LOW_AND_WIDE = '@media (max-height: 640px) and (min-width: 640px)';

/** The card when it holds fields. In a low window they go beside the text, so the button is in view. */
export const SplitRoot = styled(StateRoot)(({ theme }) => ({
  [LOW_AND_WIDE]: {
    maxWidth: 800,
    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
    // The last row takes what the fields are taller by, so the text beside them stays together.
    gridTemplateRows: 'auto auto auto 1fr',
    columnGap: theme.maker.space.xl,
    padding: theme.maker.space.md,
    '& > *': { gridColumn: 1 },
    '& > form': { gridColumn: 2, gridRow: '1 / span 4', alignSelf: 'center', marginTop: 0 },
  },
}));
