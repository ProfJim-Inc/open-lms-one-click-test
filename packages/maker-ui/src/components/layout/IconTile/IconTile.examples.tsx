import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import type { MakerExampleSet } from '../../../examples/types';
import { InboxIcon, UploadIcon } from '../../../icons';
import { IconTile } from './IconTile';

export const iconTileExamples: MakerExampleSet = {
  group: 'Layout',
  component: 'IconTile',
  examples: [
    {
      title: 'Default 32px and 40px',
      render: () => (
        <div style={{ display: 'flex', gap: 12 }}>
          <IconTile>
            <InboxIcon size={20} />
          </IconTile>
          <IconTile size={40}>
            <UploadIcon size={24} />
          </IconTile>
        </div>
      ),
    },
    {
      title: 'On a card',
      render: () => (
        <Card sx={{ maxWidth: 280 }}>
          <CardContent>
            <IconTile>
              <UploadIcon size={20} />
            </IconTile>
            <Typography variant="cardTitle" component="h3">
              Upload a SCORM package
            </Typography>
            <Typography variant="bodySm">A .zip from your authoring tool.</Typography>
          </CardContent>
        </Card>
      ),
    },
  ],
};
