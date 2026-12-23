'use client';

import type { Person, Role } from '@open-lms/contracts';
import { ConfirmDialog } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { doneCopy } from '../../people/_copy/reasons';
import { giveRoleMessage } from '../../people/_copy/roles';
import { isLeftToDo } from '../../people/_copy/sign-in-code';
import { ActionMessage } from '../../people/_person/ActionMessage';
import type { Viewer } from '../../people/_person/rules';
import { usePersonChanges } from '../../people/_person/usePersonChanges';
import * as C from '../_copy/screen';
import { giveBlockedFor } from '../_rules/holders';
import { nameOfPerson } from '../../people/_pick/people-search';
import { PersonPicker } from '../../people/_pick/PersonPicker';
import * as S from './styles';

/** What a change did, and whether someone still has something to do for it. */
export type Say = (message: string, leftToDo?: boolean) => void;

interface ConfirmProps {
  person: Person;
  role: Role;
  open: boolean;
  /** Cancel, Escape or the scrim: nothing was sent. */
  onCancel: () => void;
  /** An answer came; the dialog closes and the answer shows under the search. */
  onSettled: () => void;
  onDone: Say;
}

/** Giving a role widens what a person may do, so it is confirmed, as on the person page. */
function GiveConfirm(props: ConfirmProps): JSX.Element {
  const { person, role, open, onDone } = props;
  const changes = usePersonChanges(person);
  const give = async (): Promise<void> => {
    const action = { kind: 'give_role', role } as const;
    const result = await changes.run(action);
    props.onSettled();
    if (result?.kind === 'done') {
      onDone(doneCopy(action, result.person, result.signInCode), isLeftToDo(result.signInCode));
    } else if (result?.kind === 'gone') {
      onDone(C.goneCopy(nameOfPerson(person)));
    }
  };
  return (
    <>
      <ConfirmDialog
        open={open}
        title={C.confirmTitle(role, nameOfPerson(person))}
        message={giveRoleMessage(role)}
        confirmLabel={C.CONFIRM_GIVE}
        loading={changes.pending !== null}
        onClose={props.onCancel}
        onConfirm={() => void give()}
      />
      <ActionMessage changes={changes} place={`role:${role}`} />
    </>
  );
}

export interface GiveRoleProps {
  role: Role;
  viewer: Viewer;
  /** How many changes were made here so far. */
  changes: number;
  onDone: Say;
}

interface Picked {
  person: Person;
  open: boolean;
  /** How many changes had been made when they were picked. */
  changes: number;
}

/** The person picked, and why they cannot be given the role. */
function usePicked({ role, viewer, changes }: Omit<GiveRoleProps, 'onDone'>) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const block = picked ? giveBlockedFor(viewer, picked.person, role) : null;
  // A change made since may have lifted the block, so the person is let go, to be picked afresh.
  const stale = block !== null && picked?.changes !== changes;
  return stale ? { picked: null, block: null, setPicked } : { picked, block, setPicked };
}

/** Find a person, check they can be given the role, then confirm. */
export function GiveRole({ role, viewer, changes, onDone }: GiveRoleProps): JSX.Element {
  const { picked, block, setPicked } = usePicked({ role, viewer, changes });
  // Empty again once an answer came, so the same person can be picked for another try.
  const inField = picked && (picked.open || block !== null) ? picked.person : null;
  const choose = (person: Person | null): void => {
    const blocked = person ? giveBlockedFor(viewer, person, role) : null;
    setPicked(person ? { person, open: blocked === null, changes } : null);
  };
  return (
    <S.Picker>
      <PersonPicker
        label={C.giveLabel(role)}
        picked={inField}
        onPick={choose}
        error={block ? C.BLOCK_COPY[block] : null}
      />
      {picked && block === null ? (
        <GiveConfirm
          key={picked.person.id}
          person={picked.person}
          role={role}
          open={picked.open}
          onCancel={() => setPicked(null)}
          onSettled={() => setPicked((now) => (now ? { ...now, open: false } : null))}
          onDone={(message, leftToDo) => {
            setPicked(null);
            onDone(message, leftToDo);
          }}
        />
      ) : null}
    </S.Picker>
  );
}
