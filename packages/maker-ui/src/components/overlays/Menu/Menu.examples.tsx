import { useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { Menu } from './Menu';
import { isItem } from './menuModel';
import type { MenuEntry } from './Menu.types';
import { ArrowRightIcon, CloseIcon, FileIcon } from '../../../icons';

const ROW_ACTIONS: readonly MenuEntry[] = [
  { id: 'open', label: 'Open school', icon: <ArrowRightIcon /> },
  { id: 'rename', label: 'Rename', icon: <FileIcon /> },
  { id: 'resend', label: 'Resend invite', disabled: true, hint: 'They have already signed in.' },
  { kind: 'divider', id: 'd1' },
  { id: 'archive', label: 'Archive school', danger: true, icon: <CloseIcon /> },
];

function WithResult(): JSX.Element {
  const [last, setLast] = useState('nothing yet');
  const items = ROW_ACTIONS.map((entry) =>
    isItem(entry) ? { ...entry, onSelect: () => setLast(entry.label) } : entry,
  );
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <Menu
        label="Actions for Riverside Middle"
        items={items}
        header={{ title: 'Riverside Middle', caption: '864 learners' }}
      />
      <span>Chose: {last}</span>
    </div>
  );
}

export const menuExamples: MakerExampleSet = {
  group: 'Overlays',
  component: 'Menu',
  examples: [
    { title: 'Row actions with header', render: () => <WithResult /> },
    {
      title: 'Custom trigger',
      render: () => (
        <Menu
          label="Export"
          placement="bottom-start"
          items={[
            { id: 'csv', label: 'Export CSV' },
            { id: 'pdf', label: 'Export PDF' },
          ]}
          renderTrigger={(props) => (
            <Button {...props} variant="secondary">
              Export
            </Button>
          )}
        />
      ),
    },
  ],
};
