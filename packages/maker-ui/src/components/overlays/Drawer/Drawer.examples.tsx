import { useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { TextField } from '../../inputs/TextField';
import { useExampleSave } from '../shared/useExampleSave';
import { Drawer } from './Drawer';
import type { DrawerProps } from './Drawer.types';

type ExampleProps = Pick<DrawerProps, 'side' | 'width' | 'modal'> & { trigger: string };

function PromptDrawer({ trigger, ...rest }: ExampleProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const save = useExampleSave(() => setOpen(false));
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {trigger}
      </Button>
      <Drawer
        {...rest}
        open={open}
        onClose={() => setOpen(false)}
        title="Edit prompt"
        description="Changes apply from the next session."
        busy={save.busy}
        actions={
          <>
            <Button variant="secondary" disabled={save.busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.busy} onClick={save.run}>
              Save draft
            </Button>
          </>
        }
      >
        <TextField label="Prompt name" defaultValue="Socratic tutor" />
        <TextField label="Opening line" defaultValue="What do you already know about this?" />
        <p style={{ margin: 0 }}>The coach asks one question at a time and waits.</p>
      </Drawer>
    </>
  );
}

export const drawerExamples: MakerExampleSet = {
  group: 'Overlays',
  component: 'Drawer',
  examples: [
    { title: 'Prompt editor (modal, right)', render: () => <PromptDrawer trigger="Edit prompt" /> },
    {
      title: 'Non-modal',
      render: () => <PromptDrawer trigger="Open beside the page" modal={false} width="sm" />,
    },
    {
      title: 'Left, wide',
      render: () => <PromptDrawer trigger="Open left" side="left" width="lg" />,
    },
  ],
};
