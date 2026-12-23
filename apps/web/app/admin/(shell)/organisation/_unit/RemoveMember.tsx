'use client';

import type { OrgUnit, OrgUnitMember } from '@open-lms/contracts';
import { Button, ConfirmDialog } from '@open-lms/maker-ui';
import { useEffect, useRef, useState, type JSX, type RefObject } from 'react';
import { MEMBER_COPY, removeLabel, removeText, removeTitle } from '../_copy/members';
import { personName } from '../_copy/people';
import { alsoPlacedBy, placedByHand } from './member-rules';
import type { MemberChanges } from './useMemberChange';

export interface Removal {
  /** The list of people, which takes the focus when the row it was on is gone. */
  list: RefObject<HTMLUListElement | null>;
  open: boolean;
  /** Who the question is about; kept while it closes, so its words do not flip. */
  member: OrgUnitMember | null;
  ask: (member: OrgUnitMember) => void;
  close: () => void;
  confirm: () => void;
}

/** True when the focus is nowhere a person put it: on nothing, or still in the question as it closes. */
function focusLost(): boolean {
  const at = document.activeElement;
  return at === null || at === document.body || at.closest('[role="alertdialog"]') !== null;
}

/**
 * The button that removed a person goes with their row, and the focus would go with it. Once the
 * list is drawn without it, the focus moves to the list, so a keyboard user keeps their place.
 * The new list can arrive while the question is still closing, so that counts as lost too.
 * The same holds when the person was gone already: the list is read again and the row goes.
 */
function useFocusKept(list: Removal['list'], shown: unknown, open: boolean): RefObject<boolean> {
  const rowGoes = useRef(false);
  useEffect(() => {
    if (rowGoes.current && !open && focusLost()) {
      rowGoes.current = false;
      list.current?.focus();
    }
  }, [list, shown, open]);
  return rowGoes;
}

/** Removing one person from the unit: asks first. `shown` is the people the list now draws. */
export function useRemoveMember(changes: MemberChanges, shown: unknown): Removal {
  const list = useRef<HTMLUListElement>(null);
  const [asked, setAsked] = useState<{ member: OrgUnitMember; open: boolean } | null>(null);
  const open = asked?.open ?? false;
  const rowGoes = useFocusKept(list, shown, open);
  const close = (): void => setAsked((now) => now && { ...now, open: false });
  const remove = async ({ id, ...person }: OrgUnitMember): Promise<void> => {
    const outcome = await changes.run({ id, name: personName(person) }, 'remove');
    rowGoes.current = outcome === 'read_again';
    close();
  };
  return {
    list,
    open,
    member: asked?.member ?? null,
    ask: (member) => setAsked({ member, open: !changes.busy }),
    close,
    confirm: () => {
      if (asked !== null) {
        void remove(asked.member);
      }
    },
  };
}

interface RemoveButtonProps {
  unit: OrgUnit;
  member: OrgUnitMember;
  removal: Removal;
}

/** Offered only for a place the API would remove: one given by hand, in this unit. */
export function RemoveButton({ unit, member, removal }: RemoveButtonProps): JSX.Element | null {
  return placedByHand(member, unit.id) ? (
    <Button
      variant="secondary"
      size="sm"
      aria-label={removeLabel(personName(member))}
      onClick={() => removal.ask(member)}
    >
      {MEMBER_COPY.remove}
    </Button>
  ) : null;
}

interface RemoveDialogProps {
  unit: OrgUnit;
  removal: Removal;
  busy: boolean;
}

export function RemoveDialog({ unit, removal, busy }: RemoveDialogProps): JSX.Element | null {
  const { member } = removal;
  return member === null ? null : (
    <ConfirmDialog
      open={removal.open}
      tone="danger"
      phone="sheet"
      title={removeTitle(personName(member), unit.name)}
      message={removeText(alsoPlacedBy(member, unit.id))}
      confirmLabel={MEMBER_COPY.remove}
      loading={busy}
      onClose={removal.close}
      onConfirm={removal.confirm}
    />
  );
}
