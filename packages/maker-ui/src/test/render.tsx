import { render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MakerProvider } from '../theme/MakerProvider';

/** Renders inside the Maker theme, as an app would. */
export function renderMaker(ui: ReactElement): RenderResult {
  return render(ui, { wrapper: MakerProvider });
}
