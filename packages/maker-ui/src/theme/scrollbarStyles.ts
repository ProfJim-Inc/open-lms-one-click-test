import type { CSSObject, Theme } from '@mui/material/styles';

/** Maker's scrollbar on every scroll area: thin, rounded, warm-grey thumb on a faint track. */
export function makerScrollbarStyles(theme: Theme): CSSObject {
  const { size, thumb, track, radius } = theme.maker.additive.scrollbar;
  return {
    '::-webkit-scrollbar': { width: size, height: size },
    '::-webkit-scrollbar-thumb': { backgroundColor: thumb, borderRadius: radius },
    '::-webkit-scrollbar-track': { backgroundColor: track, borderRadius: radius },
    '::-webkit-scrollbar-corner': { backgroundColor: 'transparent' },
    '::-webkit-scrollbar-button': { display: 'none' },
    '@supports not selector(::-webkit-scrollbar)': {
      '*': { scrollbarWidth: 'thin', scrollbarColor: `${thumb} ${track}` },
    },
  };
}
