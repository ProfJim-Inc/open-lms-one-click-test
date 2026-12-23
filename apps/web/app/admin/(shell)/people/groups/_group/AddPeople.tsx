'use client';

import type { GroupMembersAdded } from '@open-lms/contracts';
import { RemoteSearchSelect, type SelectOption } from '@open-lms/maker-ui';
import { useState, type FormEvent, type JSX } from 'react';
import { TouchButton } from '../../../../_ui/TouchButton';
import * as S from '../../_person/styles';
import { addMembersAction } from '../_actions/actions';
import { ADD_COPY, ADD_HINT } from '../_copy/groups';
import { ChangeMessage, problemMessage } from './ChangeMessage';
import { FIND_PAGE_SIZE } from './find';
import { busyElsewhere, type GroupChanges, type Message } from './useGroupChanges';
import { searchProblem, usePeoplePages } from './usePeoplePages';

const PICK_FIRST = 'Choose a person to add.';

function messageOf({ added, alreadyMembers, notAdded }: GroupMembersAdded, name: string): Message {
  const place = 'add';
  if (added.length > 0) {
    return { place, tone: 'done', text: ADD_COPY.added(name) };
  }
  if (alreadyMembers.length > 0) {
    return { place, tone: 'done', text: ADD_COPY.already(name) };
  }
  return { place, tone: 'problem', text: ADD_COPY[notAdded[0]?.reason ?? 'not_found'](name) };
}

function useAddPerson(groupId: string, changes: GroupChanges) {
  const [picked, setPicked] = useState<SelectOption | null>(null);
  const [error, setError] = useState<string>();
  const pick = (option: SelectOption): void => {
    setError(undefined);
    setPicked(option);
  };
  const add = async (): Promise<void> => {
    if (picked === null) {
      setError(PICK_FIRST);
      return;
    }
    const result = await changes.run('add', () => addMembersAction(groupId, [picked.value]));
    if (result?.kind === 'added') {
      changes.say(messageOf(result.outcome, picked.label));
      setPicked(null);
    } else if (result?.kind === 'refused') {
      changes.say(problemMessage('add', result));
    }
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void add();
  };
  return { picked, pick, error, submit };
}

/** Finds one person in the organisation and adds them by hand. */
export function AddPeople(props: { groupId: string; changes: GroupChanges }): JSX.Element {
  const { groupId, changes } = props;
  const loadPage = usePeoplePages();
  const { picked, pick, error, submit } = useAddPerson(groupId, changes);
  return (
    <S.Stack>
      <S.Form aria-label="Add a person to this group" onSubmit={submit}>
        <RemoteSearchSelect
          label="Add a person"
          placeholder="Choose a person"
          hint={ADD_HINT}
          searchLabel="Search people by name or email"
          loadPage={loadPage}
          pageSize={FIND_PAGE_SIZE}
          value={picked?.value ?? null}
          valueLabel={picked?.label}
          error={error}
          errorText={searchProblem}
          onChange={(_value, option) => pick(option)}
        />
        <S.Buttons>
          <TouchButton
            type="submit"
            loading={changes.pending === 'add'}
            busyLabel="Adding"
            aria-disabled={busyElsewhere(changes, 'add') || undefined}
          >
            Add to group
          </TouchButton>
        </S.Buttons>
      </S.Form>
      <ChangeMessage changes={changes} place="add" />
    </S.Stack>
  );
}
