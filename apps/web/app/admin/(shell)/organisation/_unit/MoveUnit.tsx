'use client';

import type { OrgUnit } from '@open-lms/contracts';
import { ArrowRightIcon, Button } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { DONE_COPY } from '../_copy/changes';
import { placeOf } from '../_copy/org-tree';
import { ChangeDialog } from '../_parts/ChangeDialog';
import { groupKeyOf } from '../_tree/tree-state';
import { useOrgTree } from '../_tree/TreeProvider';
import { TO_TOP, type Place } from './move-options';
import { PlacePicker } from './PlacePicker';
import { useUnitChange } from './useUnitChange';

/** Shows a moved unit where it is now. */
function useShowMoved(): (unit: OrgUnit) => void {
  const tree = useOrgTree();
  return (unit) => {
    const from = tree.now().placedIn[unit.id] ?? groupKeyOf(unit);
    tree.dispatch({ type: 'moved', unit, from });
    tree.announce(DONE_COPY.moved(unit.name, placeOf(unit)));
    void tree.reveal(unit);
  };
}

function MoveDialog({ unit, onClose }: { unit: OrgUnit; onClose: () => void }): JSX.Element {
  const show = useShowMoved();
  const [place, setPlace] = useState<Place>(null);
  const change = useUnitChange((moved) => {
    if (moved) {
      onClose();
      show(moved);
    }
  }, onClose);
  const choose = (next: Place): void => {
    change.clear();
    setPlace(next);
  };
  const submit = (): void => {
    if (place !== null) {
      const parentId = place === TO_TOP ? null : place.id;
      void change.run({ kind: 'move', id: unit.id, parentId });
    }
  };
  return (
    <ChangeDialog
      title={`Move ${unit.name}`}
      description="Everything under it moves with it."
      submitLabel="Move unit"
      notReady={place === null}
      change={change}
      onSubmit={submit}
      onClose={onClose}
    >
      <PlacePicker unit={unit} place={place} onPlace={choose} />
    </ChangeDialog>
  );
}

/** The button and dialog that move a unit, with everything under it. */
export function MoveUnit({ unit }: { unit: OrgUnit }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" startIcon={<ArrowRightIcon />} onClick={() => setOpen(true)}>
        Move
      </Button>
      {open ? <MoveDialog unit={unit} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
