'use client';

import type { OrgUnit } from '@open-lms/contracts';
import { Button, Dialog, TrashIcon } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useRef, useState, type JSX } from 'react';
import { DELETE_COPY, DONE_COPY, inUseCopy } from '../_copy/changes';
import { MEMBER_COPY } from '../_copy/members';
import { useOrgTree } from '../_tree/TreeProvider';
import { ChangeError } from '../_parts/ChangeError';
import { useUnitChange, type UnitChange } from './useUnitChange';

interface QuestionProps {
  open: boolean;
  name: string;
  /** What is known to be in the way, or null when nothing is. */
  inTheWay: string | null;
  change: UnitChange;
  onClose: () => void;
  onConfirm: () => void;
  /** Reads the card again: what it says is in the way may be gone by now. */
  onReload: () => void;
}

function ReloadButton({ onClick }: { onClick: () => void }): JSX.Element {
  return (
    <Button variant="secondary" onClick={onClick}>
      {MEMBER_COPY.reload}
    </Button>
  );
}

/** Asks before a delete. When the answer can only be no, it tells why and offers no delete. */
function Question(props: QuestionProps): JSX.Element {
  const { name, inTheWay, change, onClose } = props;
  const leave = useRef<HTMLButtonElement>(null);
  // Asking again would get the same no, so there is nothing to confirm.
  const blocked = inTheWay !== null || change.refused === 'in_use';
  // The API's answer says it all: what was known before would say it twice, and nothing is removed.
  const answered = blocked && change.error !== null;
  const reload = (): void => {
    // The delete button may take this one's place, so the focus must not wait there.
    leave.current?.focus();
    props.onReload();
  };
  return (
    <Dialog
      open={props.open}
      role="alertdialog"
      phone="sheet"
      hideClose
      busy={change.busy}
      initialFocus={leave}
      title={blocked ? DELETE_COPY.blocked(name) : DELETE_COPY.ask(name)}
      description={answered ? undefined : (inTheWay ?? DELETE_COPY.warning)}
      onClose={onClose}
      actions={
        <>
          <Button ref={leave} variant="secondary" disabled={change.busy} onClick={onClose}>
            {blocked ? DELETE_COPY.close : DELETE_COPY.cancel}
          </Button>
          {inTheWay === null ? null : <ReloadButton onClick={reload} />}
          {blocked ? null : (
            <Button variant="danger" loading={change.busy} onClick={props.onConfirm}>
              {DELETE_COPY.confirm}
            </Button>
          )}
        </>
      }
    >
      <ChangeError error={change.error} />
    </Dialog>
  );
}

interface DeleteUnitProps {
  unit: OrgUnit;
  /** Whether the card lists someone who manages the unit: the unit itself does not say. */
  managed: boolean;
}

/** Deletes a unit after a question. The API decides; what is known to be in the way is said first. */
export function DeleteUnit({ unit, managed }: DeleteUnitProps): JSX.Element {
  const tree = useOrgTree();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const hide = (): void => setOpen(false);
  const change = useUnitChange(() => {
    tree.dispatch({ type: 'deleted', id: unit.id });
    tree.announce(DONE_COPY.deleted(unit.name));
    hide();
    tree.select(null);
    tree.focusTree();
  }, hide);
  const close = (): void => {
    hide();
    change.clear();
  };
  const reload = (): void => {
    change.clear();
    router.refresh();
  };
  return (
    <>
      <Button variant="secondary" startIcon={<TrashIcon />} onClick={() => setOpen(true)}>
        Delete
      </Button>
      <Question
        open={open}
        name={unit.name}
        inTheWay={inUseCopy({ units: unit.childCount, people: unit.memberCount, roles: managed })}
        change={change}
        onClose={close}
        onReload={reload}
        onConfirm={() => void change.run({ kind: 'delete', id: unit.id })}
      />
    </>
  );
}
