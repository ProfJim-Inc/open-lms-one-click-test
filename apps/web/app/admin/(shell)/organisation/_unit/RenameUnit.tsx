'use client';

import type { OrgUnit } from '@open-lms/contracts';
import { Button, PencilIcon } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { DONE_COPY } from '../_copy/changes';
import { ChangeDialog } from '../_parts/ChangeDialog';
import { useOrgTree } from '../_tree/TreeProvider';
import { useName } from './useName';
import { useUnitChange } from './useUnitChange';

function RenameDialog({ unit, onClose }: { unit: OrgUnit; onClose: () => void }): JSX.Element {
  const tree = useOrgTree();
  const { name, check, field } = useName(unit.name);
  const change = useUnitChange((renamed) => {
    if (renamed) {
      tree.dispatch({ type: 'saved', unit: renamed });
      tree.announce(DONE_COPY.renamed(renamed.name));
      onClose();
    }
  }, onClose);
  const submit = (): void => {
    if (name.trim() === unit.name) {
      onClose();
    } else if (check()) {
      void change.run({ kind: 'rename', id: unit.id, name });
    }
  };
  return (
    <ChangeDialog
      title={`Rename ${unit.name}`}
      submitLabel="Save name"
      change={change}
      onSubmit={submit}
      onClose={onClose}
    >
      {field}
    </ChangeDialog>
  );
}

/** The button and dialog that rename a unit. */
export function RenameUnit({ unit }: { unit: OrgUnit }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" startIcon={<PencilIcon />} onClick={() => setOpen(true)}>
        Rename
      </Button>
      {open ? <RenameDialog unit={unit} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
