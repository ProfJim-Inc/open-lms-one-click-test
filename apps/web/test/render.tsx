import { MakerProvider } from '@open-lms/maker-ui';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';

function InTheme({ children }: { children: ReactNode }) {
  return <MakerProvider>{children}</MakerProvider>;
}

/** Renders inside the Maker theme, as the root layout does. */
export function renderInTheme(ui: ReactNode): RenderResult {
  return render(ui, { wrapper: InTheme });
}
