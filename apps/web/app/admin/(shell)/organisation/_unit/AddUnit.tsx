'use client';

import type { OrgUnit, OrgUnitKind } from '@open-lms/contracts';
import { Button, PlusIcon, RadioGroup, type RadioOption } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { DONE_COPY } from '../_copy/changes';
import { KIND_LABELS } from '../_copy/org-tree';
import { ChangeDialog } from '../_parts/ChangeDialog';
import { useOrgTree } from '../_tree/TreeProvider';
import { useName } from './useName';
import { useUnitChange } from './useUnitChange';

const kindsUnder = (parent: OrgUnit | null): RadioOption[] => [
  {
    value: 'division',
    label: KIND_LABELS.division,
    disabled: parent?.kind === 'team',
    description: parent?.kind === 'team' ? 'A division cannot go under a team' : undefined,
  },
  { value: 'team', label: KIND_LABELS.team },
];

/** Shows an added unit in the tree, then opens its card. */
function useShowAdded(): (unit: OrgUnit) => Promise<void> {
  const tree = useOrgTree();
  return async (unit) => {
    tree.dispatch({ type: 'added', unit });
    tree.announce(DONE_COPY.added(unit.name));
    await tree.reveal(unit);
    tree.select(unit.id);
    tree.focusTree();
  };
}

interface AddDialogProps {
  parent: OrgUnit | null;
  onClose: () => void;
}

function AddDialog({ parent, onClose }: AddDialogProps): JSX.Element {
  const show = useShowAdded();
  const { name, check, field } = useName('');
  const [kind, setKind] = useState<OrgUnitKind>(parent?.kind ?? 'division');
  const change = useUnitChange((unit) => {
    if (unit) {
      onClose();
      void show(unit);
    }
  }, onClose);
  const submit = (): void => {
    if (check()) {
      void change.run({ kind: 'create', name, unitKind: kind, parentId: parent?.id ?? null });
    }
  };
  return (
    <ChangeDialog
      title="Add a division or team"
      description={parent ? `It goes under ${parent.name}.` : 'It goes at the top of the tree.'}
      submitLabel="Add"
      change={change}
      onSubmit={submit}
      onClose={onClose}
    >
      {field}
      <RadioGroup
        label="Kind"
        options={kindsUnder(parent)}
        value={kind}
        onChange={(value) => setKind(value === 'team' ? 'team' : 'division')}
      />
    </ChangeDialog>
  );
}

/** The button and dialog that add a unit under `parent`, or at the top. */
export function AddUnit({ parent }: { parent: OrgUnit | null }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" startIcon={<PlusIcon />} onClick={() => setOpen(true)}>
        {parent ? 'Add under it' : 'Add division'}
      </Button>
      {open ? <AddDialog parent={parent} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
