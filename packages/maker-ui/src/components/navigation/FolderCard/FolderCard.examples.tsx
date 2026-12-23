import type { MakerExampleSet } from '../../../examples/types';
import { Menu } from '../../overlays/Menu';
import { FolderCard, FolderGrid } from './FolderCard';

const NAMES = ['Session summaries', 'Learning progress', 'Practice feedback', 'Homework help'];
const noop = () => {};

const menu = (name: string) => (
  <Menu
    label={`Actions for folder ${name}`}
    items={[
      { id: 'edit', label: 'Edit folder', onSelect: noop },
      { kind: 'divider', id: 'divider' },
      { id: 'delete', label: 'Delete folder', danger: true, onSelect: noop },
    ]}
  />
);

export const folderCardExamples: MakerExampleSet = {
  group: 'Navigation',
  component: 'FolderCard',
  examples: [
    {
      title: 'Subfolder grid with menus',
      render: () => (
        <FolderGrid aria-label="Subfolders">
          {NAMES.map((name) => (
            <FolderCard key={name} name={name} onOpen={noop} actions={menu(name)} />
          ))}
        </FolderGrid>
      ),
    },
    {
      title: 'Long name: tooltip only when cut',
      render: () => (
        <div style={{ width: 240 }}>
          <FolderGrid aria-label="Subfolders">
            <FolderCard name="Weekly parent updates for every school" onOpen={noop} />
          </FolderGrid>
        </div>
      ),
    },
  ],
};
