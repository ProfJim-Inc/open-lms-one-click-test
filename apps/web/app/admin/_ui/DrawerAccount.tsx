'use client';

import { styled } from '@mui/material/styles';
import { ShellAccount } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { ShellPerson } from './shell-model';

const SignOut = styled('button')(({ theme }) => {
  const { rail, corner, space, text, scale } = theme.maker;
  return {
    ...theme.typography.label,
    flex: 'none',
    minHeight: 44,
    padding: `0 ${space.sm}px`,
    border: 0,
    borderRadius: corner.controlSm,
    background: rail.tile,
    color: text.onAction,
    cursor: 'pointer',
    '&:hover': { background: rail.tileHover },
    '&:focus-visible': { outline: `2px solid ${scale.gold['400']}`, outlineOffset: 2 },
  };
});

/** Who is signed in, and the way out, in the phone menu. */
export function DrawerAccount(props: {
  person: ShellPerson;
  signOutPath: string | null;
}): JSX.Element {
  const { person, signOutPath } = props;
  return (
    <>
      <ShellAccount
        name={person.name}
        role={person.roles.join(', ') || undefined}
        compact={false}
      />
      {signOutPath === null ? null : (
        <form action={signOutPath} method="post">
          <SignOut type="submit">Sign out</SignOut>
        </form>
      )}
    </>
  );
}
