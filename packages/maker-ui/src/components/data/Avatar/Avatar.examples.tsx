import type { MakerExampleSet } from '../../../examples/types';
import { Avatar } from './Avatar';

const row = { display: 'flex', alignItems: 'center', gap: 12 } as const;

export const avatarExamples: MakerExampleSet = {
  group: 'Data',
  component: 'Avatar',
  examples: [
    {
      title: 'Beside a name',
      render: () => (
        <div style={row}>
          <Avatar name="Sam Adeyemi" />
          Sam Adeyemi
        </div>
      ),
    },
    {
      title: 'Without a name',
      render: () => (
        <div style={row}>
          <Avatar name="ben.carter@example.org" />
          ben.carter@example.org
        </div>
      ),
    },
  ],
};
