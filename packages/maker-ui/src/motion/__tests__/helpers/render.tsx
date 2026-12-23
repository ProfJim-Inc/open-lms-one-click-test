import { render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MakerProvider } from '../../../theme';

/** Renders inside the Maker theme, as every app does. */
export function renderMaker(ui: ReactElement): RenderResult {
  return render(ui, { wrapper: ({ children }) => <MakerProvider>{children}</MakerProvider> });
}
