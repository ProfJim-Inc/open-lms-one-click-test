import type { MakerExampleSet } from '../../../examples/types';
import { Meter } from './Meter';

export const meterExamples: MakerExampleSet = {
  group: 'Data',
  component: 'Meter',
  examples: [
    {
      title: 'Beside the number it draws',
      render: () => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: 180 }}>
          <Meter value={5 / 6} style={{ flex: 1 }} />
          <span>5 of 6</span>
        </div>
      ),
    },
    {
      title: 'Nothing yet, and all of it',
      render: () => (
        <div style={{ display: 'grid', gap: 12, width: 180 }}>
          <Meter value={0} />
          <Meter value={1} />
        </div>
      ),
    },
  ],
};
