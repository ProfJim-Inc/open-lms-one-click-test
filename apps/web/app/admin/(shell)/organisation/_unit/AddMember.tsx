'use client';

import type { OrgUnit, Person } from '@open-lms/contracts';
import { Button, ConfirmDialog } from '@open-lms/maker-ui';
import { useRef, useState, type JSX } from 'react';
import { nameOfPerson } from '../../people/_pick/people-search';
import { PersonPicker } from '../../people/_pick/PersonPicker';
import { addTitle, MEMBER_COPY } from '../_copy/members';
import { Quiet, Stack } from '../_tree/styles';
import type { MemberChanges } from './useMemberChange';

interface AddMemberProps {
  unit: OrgUnit;
  changes: MemberChanges;
}

/** The person picked, and whether the question about them is open. */
function useAdding(changes: MemberChanges) {
  const [picked, setPicked] = useState<Person | null>(null);
  const [asking, setAsking] = useState(false);
  const pick = (person: Person | null): void => {
    setPicked(person);
    setAsking(person !== null);
  };
  const add = async (person: Person): Promise<void> => {
    const outcome = await changes.run({ id: person.id, name: nameOfPerson(person) }, 'add');
    if (outcome === 'try_again') {
      setAsking(false);
    } else if (outcome !== null) {
      pick(null);
    }
  };
  return { picked, asking, pick, add, ask: () => setAsking(true) };
}

/**
 * Find a person, confirm, and place them in this unit. The picker is then ready for the next,
 * or keeps the person when trying again may work.
 */
export function AddMember({ unit, changes }: AddMemberProps): JSX.Element {
  const { picked, asking, pick, add, ask } = useAdding(changes);
  const area = useRef<HTMLDivElement>(null);
  const deactivated = picked?.status === 'deactivated';
  const askAgain = (): void => {
    // The question gives the focus back to where it was, and this button may be gone by then.
    area.current?.querySelector('button')?.focus();
    ask();
  };
  return (
    <Stack ref={area}>
      <PersonPicker label={MEMBER_COPY.add} picked={picked} onPick={pick} />
      {deactivated ? <Quiet role="alert">{MEMBER_COPY.deactivated}</Quiet> : null}
      {picked && !asking ? (
        <Button variant="secondary" onClick={askAgain}>
          {MEMBER_COPY.addSubmit}
        </Button>
      ) : null}
      {picked && asking ? (
        <ConfirmDialog
          open={!deactivated}
          phone="sheet"
          title={addTitle(nameOfPerson(picked), unit.name)}
          message={MEMBER_COPY.addHint}
          confirmLabel={MEMBER_COPY.addSubmit}
          loading={changes.busy}
          onClose={() => pick(null)}
          onConfirm={() => void add(picked)}
        />
      ) : null}
    </Stack>
  );
}
