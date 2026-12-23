'use client';

import type { OrgUnit, Person, UnitRoleHolder } from '@open-lms/contracts';
import { ConfirmDialog } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { BLOCK_COPY } from '../_copy/screen';
import * as C from '../_copy/units';
import type { Viewer } from '../../people/_person/rules';
import { nameOfPerson } from '../../people/_pick/people-search';
import { PersonPicker } from '../../people/_pick/PersonPicker';
import { giveManagerBlocked } from '../_rules/holders';
import * as S from '../_screen/styles';
import type { UnitChanges } from './useUnitChange';

export interface GiveManagerProps {
  unit: OrgUnit;
  /** Who manages the unit now, so one of them is not made a manager again. */
  managers: readonly UnitRoleHolder[];
  viewer: Viewer;
  changes: UnitChanges;
}

/** Find a person, check they can be made a manager of this unit, then confirm. */
export function GiveManager({ unit, managers, viewer, changes }: GiveManagerProps): JSX.Element {
  const [picked, setPicked] = useState<Person | null>(null);
  const block = picked ? giveManagerBlocked(viewer, picked, managers) : null;
  const give = async (person: Person): Promise<void> => {
    await changes.run(person.id, nameOfPerson(person), 'give');
    setPicked(null);
  };
  return (
    <S.Picker>
      <PersonPicker
        label={C.GIVE_MANAGER}
        picked={picked}
        onPick={setPicked}
        error={block ? BLOCK_COPY[block] : null}
      />
      {picked ? (
        <ConfirmDialog
          open={block === null}
          title={C.confirmManager(nameOfPerson(picked), unit.name)}
          message={C.CONFIRM_MANAGER_TEXT}
          confirmLabel={C.CONFIRM_MANAGER}
          loading={changes.pending !== null}
          onClose={() => setPicked(null)}
          onConfirm={() => void give(picked)}
        />
      ) : null}
    </S.Picker>
  );
}
