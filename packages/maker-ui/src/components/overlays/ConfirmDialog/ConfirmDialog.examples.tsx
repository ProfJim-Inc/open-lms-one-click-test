import { useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { useExampleSave } from '../shared/useExampleSave';
import { ConfirmDialog } from './ConfirmDialog';
import type { ConfirmTone } from './ConfirmDialog.types';

interface ConfirmExampleProps {
  tone: ConfirmTone;
  trigger: string;
  title: string;
  message: string;
  confirmLabel: string;
}

function ConfirmExample({ tone, trigger, ...copy }: ConfirmExampleProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const save = useExampleSave(() => setOpen(false));
  return (
    <>
      <Button variant={tone === 'danger' ? 'danger' : 'secondary'} onClick={() => setOpen(true)}>
        {trigger}
      </Button>
      <ConfirmDialog
        {...copy}
        open={open}
        tone={tone}
        loading={save.busy}
        onClose={() => setOpen(false)}
        onConfirm={save.run}
      />
    </>
  );
}

export const confirmDialogExamples: MakerExampleSet = {
  group: 'Overlays',
  component: 'ConfirmDialog',
  examples: [
    {
      title: 'Danger: archive',
      render: () => (
        <ConfirmExample
          tone="danger"
          trigger="Archive school"
          title="Archive Riverside Middle?"
          message="Learners lose access until you restore it. Reports stay."
          confirmLabel="Archive school"
        />
      ),
    },
    {
      title: 'Default: publish',
      render: () => (
        <ConfirmExample
          tone="default"
          trigger="Publish prompt"
          title="Publish this version?"
          message="Every coach using this prompt switches to it at the next session."
          confirmLabel="Publish"
        />
      ),
    },
  ],
};
