import { styled } from '@mui/material/styles';
import type { ElementType, JSX, MouseEvent, ReactNode } from 'react';
import { focusRing } from '../../internal';

export interface ShellLockupProps {
  href: string;
  /** Accessible name of the link, "Admin, go to overview". */
  label: string;
  /** The product word under the mark, "Admin"; hidden in the phone bar. */
  word: string;
  /** The brand mark drawn in the framed tile, such as an `img` or icon. */
  mark: ReactNode;
  /** Element for the link, such as a router Link. Defaults to `a`. */
  linkComponent?: ElementType;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}

// v14 `.lockup`: framed mark with the gold word; stacked in the rail.
const LockupRoot = styled('a')(({ theme }) => {
  const { scale, corner, space } = theme.maker;
  return {
    display: 'flex',
    alignItems: 'center',
    gap: space.xs,
    borderRadius: corner.controlSm,
    color: scale.gold['400'],
    textDecoration: 'none',
    '&:focus-visible': focusRing(theme, 'onDark'),
    '[data-layout="rail"] &': { flexDirection: 'column' },
  };
});

const Mark = styled('span')(({ theme }) => {
  const { scale, corner, additive } = theme.maker;
  return {
    display: 'grid',
    placeItems: 'center',
    width: 40,
    height: 40,
    boxSizing: 'border-box',
    borderRadius: corner.controlLg,
    border: `1px solid ${scale.gold['400']}`,
    background: additive.shell.rail.mark,
    color: additive.shell.onRail,
    '& img': { width: 24, height: 24 },
  };
});

const Word = styled('span')(({ theme }) => ({
  ...theme.typography.micro,
  '[data-layout="phone"] &': { display: 'none' },
}));

/** The shell's brand slot: the framed mark and product word, linking home. */
export function ShellLockup(props: ShellLockupProps): JSX.Element {
  const { href, label, word, mark, linkComponent = 'a', onClick } = props;
  return (
    <LockupRoot as={linkComponent} href={href} aria-label={label} onClick={onClick}>
      <Mark aria-hidden="true">{mark}</Mark>
      <Word aria-hidden="true">{word}</Word>
    </LockupRoot>
  );
}
