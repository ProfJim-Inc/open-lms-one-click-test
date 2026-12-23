import CssBaseline from '@mui/material/CssBaseline';
import GlobalStyles from '@mui/material/GlobalStyles';
import { ThemeProvider } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import { useMemo } from 'react';
import type { JSX, ReactNode } from 'react';
import { createMakerTheme } from './createMakerTheme';
import { makerFontFaces } from './fonts';
import { makerScrollbarStyles } from './scrollbarStyles';

export interface MakerProviderProps {
  children: ReactNode;
  /** Where the app self-serves `InterVariable.woff2`; omit it when using the `./font` entry. */
  baseUrl?: string;
  /** A theme built with `createMakerTheme`; defaults to the plain Maker theme. */
  theme?: Theme;
}

function bodyStyles(theme: Theme): { body: { backgroundColor: string; color: string } } {
  return { body: { backgroundColor: theme.maker.surface.page, color: theme.maker.text.primary } };
}

/** Maker theme, CssBaseline, an optional self-served Inter face, the page background and scrollbars. */
export function MakerProvider({ children, baseUrl, theme }: MakerProviderProps): JSX.Element {
  const resolved = useMemo(() => theme ?? createMakerTheme(), [theme]);
  // Only when the app serves its own file: a default would request a file that may not exist.
  const fontFaces = useMemo(
    () => (baseUrl === undefined ? null : makerFontFaces(baseUrl)),
    [baseUrl],
  );
  return (
    <ThemeProvider theme={resolved}>
      {fontFaces && <GlobalStyles styles={fontFaces} />}
      <CssBaseline />
      <GlobalStyles styles={bodyStyles} />
      <GlobalStyles styles={makerScrollbarStyles} />
      {children}
    </ThemeProvider>
  );
}
