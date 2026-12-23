import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { useToast } from './ToastContext';
import { ToastProvider } from './ToastProvider';

const row = { display: 'flex', flexWrap: 'wrap', gap: 12 } as const;

function Triggers(): JSX.Element {
  const toast = useToast();
  return (
    <div style={row}>
      <Button variant="secondary" onClick={() => toast.success('Prompt saved.')}>
        Saved
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast.error("Couldn't save. Check your connection.", {
            action: { label: 'Retry', onAction: () => toast.success('Prompt saved.') },
          })
        }
      >
        Failed with retry
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast.success('School archived.', {
            action: {
              label: 'Undo',
              onAction: () => toast.show({ message: 'Archive undone.', tone: 'info' }),
            },
          })
        }
      >
        Archived with undo
      </Button>
    </div>
  );
}

export const toastExamples: MakerExampleSet = {
  group: 'Overlays',
  component: 'Toast',
  examples: [
    {
      title: 'Saved, failed and undo (stack of 3)',
      render: () => (
        <ToastProvider>
          <Triggers />
        </ToastProvider>
      ),
    },
  ],
};
