import type { Theme } from '@mui/material/styles';

const bare = (query: string): string => query.replace(/^@media\s*/, '');

/** The phone shell: a narrow screen, or a short one such as a phone on its side. */
export function phoneShellQuery(theme: Theme): string {
  const { shortMax } = theme.maker.additive.shell;
  return `${bare(theme.breakpoints.down('md'))}, (max-height:${shortMax}px)`;
}

/** A side padding that never lets a notch cover the content. */
export const safeSide = (side: 'left' | 'right', padding: number): string =>
  `max(${padding}px, env(safe-area-inset-${side}))`;
