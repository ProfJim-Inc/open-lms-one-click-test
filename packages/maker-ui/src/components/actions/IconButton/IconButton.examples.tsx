import type { MakerExampleSet } from '../../../examples/types';
import { IconButton } from './IconButton';
import { CloseIcon, PlusIcon, SearchIcon, UploadIcon } from '../../../icons';

const row = { display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' } as const;

export const iconButtonExamples: MakerExampleSet = {
  group: 'Actions',
  component: 'IconButton',
  examples: [
    {
      title: 'Ghost',
      render: () => (
        <IconButton aria-label="Close">
          <CloseIcon />
        </IconButton>
      ),
    },
    {
      title: 'Variants',
      render: () => (
        <div style={row}>
          <IconButton aria-label="Add" variant="primary" size="md">
            <PlusIcon size={20} />
          </IconButton>
          <IconButton aria-label="Upload" variant="secondary" size="md">
            <UploadIcon size={20} />
          </IconButton>
          <IconButton aria-label="Remove" variant="danger" size="md">
            <CloseIcon size={20} />
          </IconButton>
        </div>
      ),
    },
    {
      title: 'Sizes',
      render: () => (
        <div style={row}>
          <IconButton aria-label="Search, small" size="sm">
            <SearchIcon size={18} />
          </IconButton>
          <IconButton aria-label="Search, medium" size="md">
            <SearchIcon size={20} />
          </IconButton>
          <IconButton aria-label="Search, large" size="lg">
            <SearchIcon size={24} />
          </IconButton>
        </div>
      ),
    },
    {
      title: 'Loading',
      render: () => (
        <IconButton aria-label="Refreshing" variant="secondary" size="md" loading>
          <SearchIcon size={20} />
        </IconButton>
      ),
    },
    {
      title: 'Disabled',
      render: () => (
        <IconButton aria-label="Close" disabled>
          <CloseIcon />
        </IconButton>
      ),
    },
  ],
};
