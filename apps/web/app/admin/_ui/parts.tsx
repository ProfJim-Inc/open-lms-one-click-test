'use client';

import MuiCard from '@mui/material/Card';
import { styled } from '@mui/material/styles';
import NextLink from 'next/link';
import type { ComponentProps, JSX } from 'react';

/**
 * A link inside the admin area. It is not fetched ahead of a click: every fetch of an admin
 * page asks the API who is signed in, and a fetch that is cut short shows up as a failed request.
 */
export function ShellLink(props: ComponentProps<typeof NextLink>): JSX.Element {
  return <NextLink prefetch={false} {...props} />;
}

/** A page's blocks, stacked at the gap the shell sets for the screen's size. */
export const PageStack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: `var(--maker-page-gap, ${theme.maker.space.lg}px)`,
  minWidth: 0,
}));

/** Maker's card, as the theme draws it. */
export const Card = styled(MuiCard)({ minWidth: 0 });

/** Text for screen readers only. */
export const VisuallyHidden = styled('span')({
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
  border: 0,
});

/** A link that reads as an action: at least 44px tall so it is easy to tap. */
export const ActionLink = styled(ShellLink)(({ theme }) => ({
  ...theme.typography.buttonMd,
  display: 'inline-flex',
  alignItems: 'center',
  gap: theme.maker.space.xxs,
  minHeight: 44,
  borderRadius: theme.maker.corner.controlSm,
  color: theme.maker.border.focused,
  textDecoration: 'underline',
  textUnderlineOffset: 3,
  '&:hover': { textDecorationThickness: 2 },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));
