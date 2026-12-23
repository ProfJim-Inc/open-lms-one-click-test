import { useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { TextField } from '../../inputs/TextField';
import { useExampleSave } from '../shared/useExampleSave';
import { Dialog } from './Dialog';
import type { DialogSize } from './Dialog.types';

function RenameDialog(): JSX.Element {
  const [open, setOpen] = useState(false);
  const save = useExampleSave(() => setOpen(false));
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Rename school
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Rename school"
        description="Learners and teachers see the new name."
        busy={save.busy}
        actions={
          <>
            <Button variant="secondary" disabled={save.busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.busy} onClick={save.run}>
              Save
            </Button>
          </>
        }
      >
        <TextField label="School name" defaultValue="Riverside Middle School" />
        <TextField label="Short name" hint="Shown in the nav rail." defaultValue="Riverside" />
      </Dialog>
    </>
  );
}

function SizedDialog({ size }: { size: DialogSize }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open {size} dialog
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Version notes"
        size={size}
        actions={<Button onClick={() => setOpen(false)}>Done</Button>}
      >
        <p style={{ margin: 0 }}>
          The coach now asks one question at a time and waits for the learner to finish.
        </p>
      </Dialog>
    </>
  );
}

function HeaderActionsDialog(): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open version history
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Version history"
        size="lg"
        maxHeight={800}
        headerActions={
          <Button variant="secondary" size="sm">
            v9 · Current
          </Button>
        }
        actions={<Button onClick={() => setOpen(false)}>Done</Button>}
      >
        <p style={{ margin: 0 }}>Each saved version, newest first.</p>
      </Dialog>
    </>
  );
}

function DividedDialog(): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open setup form
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add an organisation"
        size="lg"
        dividers
        actions={<Button onClick={() => setOpen(false)}>Create organisation</Button>}
      >
        <p style={{ margin: 0 }}>A long form scrolls between the two hairlines.</p>
      </Dialog>
    </>
  );
}

export const dialogExamples: MakerExampleSet = {
  group: 'Overlays',
  component: 'Dialog',
  examples: [
    { title: 'Form with busy save', render: () => <RenameDialog /> },
    { title: 'Small', render: () => <SizedDialog size="sm" /> },
    { title: 'Large', render: () => <SizedDialog size="lg" /> },
    { title: 'Header actions and a height cap', render: () => <HeaderActionsDialog /> },
    { title: 'Dividers for a long form', render: () => <DividedDialog /> },
  ],
};
