import type { MakerExampleSet } from '../../../examples/types';
import { FileDrop } from './FileDrop';

const tile = { maxWidth: 360 } as const;
// About 24 KB, so the row shows a realistic size.
const LOGO = new File(['x'.repeat(24 * 1024)], 'school-logo.svg', { type: 'image/svg+xml' });

export const fileDropExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'FileDrop',
  examples: [
    {
      title: 'Empty',
      render: () => (
        <div style={tile}>
          <FileDrop
            label="School logo"
            accept=".png,.svg"
            maxBytes={2 * 1024 * 1024}
            hint="PNG or SVG, up to 2 MB."
          />
        </div>
      ),
    },
    {
      title: 'Selected file',
      render: () => (
        <div style={tile}>
          <FileDrop label="School logo" defaultValue={LOGO} />
        </div>
      ),
    },
    {
      title: 'Error',
      render: () => (
        <div style={tile}>
          <FileDrop label="Roster" accept=".csv" error="Upload a roster before you continue." />
        </div>
      ),
    },
    {
      title: 'Disabled',
      render: () => (
        <div style={tile}>
          <FileDrop label="School logo" disabled />
        </div>
      ),
    },
  ],
};
