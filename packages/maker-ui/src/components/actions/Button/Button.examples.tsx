import { useState, type JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Button } from './Button';
import { ArrowRightIcon, PlusIcon, UploadIcon } from '../../../icons';

const row = { display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' } as const;

interface BusyOnClickProps {
  label: string;
  busyLabel?: string;
  danger?: boolean;
  fullWidth?: boolean;
}

/** Goes busy on its first click and stays busy, so the busy label can be looked at. */
function BusyOnClick(props: BusyOnClickProps): JSX.Element {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      fullWidth={props.fullWidth}
      variant={props.danger ? 'danger' : 'primary'}
      loading={busy}
      busyLabel={props.busyLabel}
      onClick={() => setBusy(true)}
    >
      {props.label}
    </Button>
  );
}

export const buttonExamples: MakerExampleSet = {
  group: 'Actions',
  component: 'Button',
  examples: [
    { title: 'Primary', render: () => <Button>Save changes</Button> },
    { title: 'Secondary', render: () => <Button variant="secondary">Cancel</Button> },
    { title: 'Tertiary', render: () => <Button variant="tertiary">View all</Button> },
    { title: 'Danger', render: () => <Button variant="danger">Remove learner</Button> },
    {
      title: 'Sizes',
      render: () => (
        <div style={row}>
          <Button size="sm">Small</Button>
          <Button size="md">Medium</Button>
          <Button size="lg">Large</Button>
        </div>
      ),
    },
    {
      title: 'With icons',
      render: () => (
        <div style={row}>
          <Button startIcon={<PlusIcon />}>Invite</Button>
          <Button variant="secondary" endIcon={<ArrowRightIcon />}>
            Next
          </Button>
        </div>
      ),
    },
    {
      title: 'Loading',
      render: () => (
        <div style={row}>
          <Button loading>Saving</Button>
          <Button variant="secondary" loading startIcon={<UploadIcon />}>
            Uploading
          </Button>
        </div>
      ),
    },
    {
      title: 'Busy label',
      render: () => (
        <div style={row}>
          <BusyOnClick label="Make path" busyLabel="Making" />
          <BusyOnClick label="Create organisation" busyLabel="Creating" />
          <BusyOnClick label="Delete" danger />
        </div>
      ),
    },
    {
      title: 'Busy label in a parent sized by its content',
      render: () => (
        <span style={{ display: 'inline-flex' }}>
          <BusyOnClick label="Create organisation" busyLabel="Creating" />
        </span>
      ),
    },
    {
      title: 'Busy label, full width',
      render: () => <BusyOnClick fullWidth label="Make path" busyLabel="Making" />,
    },
    {
      title: 'Disabled',
      render: () => (
        <div style={row}>
          <Button disabled>Save changes</Button>
          <Button variant="secondary" disabled>
            Cancel
          </Button>
        </div>
      ),
    },
    { title: 'Full width', render: () => <Button fullWidth>Continue</Button> },
    {
      title: 'Edge start: label aligned with the text above',
      render: () => (
        <div style={{ display: 'grid', justifyItems: 'start' }}>
          <span>Made learning takeaways shorter.</span>
          <Button variant="tertiary" size="sm" edge="start">
            View prompt
          </Button>
        </div>
      ),
    },
  ],
};
