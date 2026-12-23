import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { IconButton } from '../../actions/IconButton';
import { Tooltip } from './Tooltip';
import { CloseIcon, UploadIcon } from '../../../icons';

const row = { display: 'flex', gap: 12, alignItems: 'center' } as const;

export const tooltipExamples: MakerExampleSet = {
  group: 'Overlays',
  component: 'Tooltip',
  examples: [
    {
      title: 'Icon buttons',
      render: () => (
        <div style={row}>
          <Tooltip title="Upload a roster CSV">
            <IconButton aria-label="Upload roster">
              <UploadIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Archived schools keep their reports" placement="top">
            <IconButton aria-label="Archive school">
              <CloseIcon />
            </IconButton>
          </Tooltip>
        </div>
      ),
    },
    {
      title: 'On a button, no delay',
      render: () => (
        <Tooltip title="Saved versions stay for 90 days" delay={0}>
          <Button variant="secondary">Version history</Button>
        </Tooltip>
      ),
    },
  ],
};
