'use client';

import type { OrgUnit } from '@open-lms/contracts';
import { RemoteSearchSelect } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useTransition, type JSX } from 'react';
import * as C from '../_copy/units';
import { rolesHref, type RolesState } from '../_state/address';
import * as S from '../_screen/styles';
import { useUnitPages } from './useUnitPages';

export interface UnitPickerProps {
  state: RolesState;
  /** The unit shown now, so its name reads in the field. */
  chosen: OrgUnit | null;
}

/** Search the units by name; choosing one puts it in the address and shows its managers. */
export function UnitPicker({ state, chosen }: UnitPickerProps): JSX.Element {
  const router = useRouter();
  const loadUnits = useUnitPages();
  const [, startTransition] = useTransition();
  const choose = (id: string): void => {
    startTransition(() => router.push(rolesHref({ ...state, unit: id }), { scroll: false }));
  };
  return (
    <S.Picker>
      <RemoteSearchSelect
        label={C.PICK_UNIT}
        hint={C.PICK_UNIT_HINT}
        placeholder={C.PICK_UNIT}
        searchLabel={C.PICK_UNIT}
        // Only a unit that was read has a name; the field would show the id of any other.
        value={chosen?.id ?? null}
        valueLabel={chosen?.name}
        loadPage={loadUnits}
        errorText={() => C.PICK_UNIT_FAILED}
        onChange={choose}
      />
    </S.Picker>
  );
}
