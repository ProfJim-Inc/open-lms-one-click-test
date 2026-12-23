import { useTheme } from '@mui/material/styles';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { exampleArt } from '../shared/exampleArt';
import { MediaBand } from './MediaBand';

function ArtBand(props: { aspectRatio?: string; maxHeight?: string }): JSX.Element {
  return <MediaBand src={exampleArt(useTheme())} {...props} />;
}

export const mediaBandExamples: MakerExampleSet = {
  group: 'Layout',
  component: 'MediaBand',
  examples: [
    { title: 'Image, 16:9', render: () => <ArtBand /> },
    { title: 'Capped height', render: () => <ArtBand aspectRatio="2 / 1" maxHeight="120px" /> },
    { title: 'No media', render: () => <MediaBand /> },
  ],
};
