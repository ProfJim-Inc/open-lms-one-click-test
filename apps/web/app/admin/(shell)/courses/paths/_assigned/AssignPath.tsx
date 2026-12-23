'use client';

import type { AssignmentTarget, Person } from '@open-lms/contracts';
import { Checkbox, RadioGroup } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { PersonPicker } from '../../../people/_pick/PersonPicker';
import { nameOfPerson } from '../../../people/_pick/people-search';
import type { Audience } from '../../_actions/assign';
import { AudiencePicker } from '../../_assigned/AudiencePicker';
import { targetOf } from '../../_assigned/model';
import { assignPathAction } from '../_actions/actions';
import type { AssignPathResult } from '../_actions/paths';
import { COPY as C, saveFailed } from './copy';
import { DueFields } from './DueFields';
import { dueOf, NO_DUE, type DueDraft } from './model';
import { SaveDialog } from './SaveDialog';
import { useSave } from './useSave';

const WHO = [
  { value: 'audience', label: C.audience },
  { value: 'person', label: C.person },
  { value: 'everyone', label: C.everyone },
] as const;

interface Draft {
  who: (typeof WHO)[number]['value'];
  person: Person | null;
  audience: Audience | null;
  below: boolean;
  due: DueDraft;
}

const START: Draft = { who: 'audience', person: null, audience: null, below: true, due: NO_DUE };

interface Chosen {
  name: string;
  target: AssignmentTarget;
}

function chosenOf({ who, person, audience, below }: Draft): Chosen | null {
  if (who === 'everyone') {
    return { name: C.everyoneName, target: { kind: 'organisation' } };
  }
  if (who === 'person') {
    return person && { name: nameOfPerson(person), target: { kind: 'person', userId: person.id } };
  }
  return audience && { name: audience.name, target: targetOf(audience, below) };
}

interface WhoProps {
  draft: Draft;
  disabled: boolean;
  set: (change: Partial<Draft>) => void;
}

function AudienceChoice({ draft, disabled, set }: WhoProps): JSX.Element {
  const { audience, below } = draft;
  return (
    <>
      <AudiencePicker
        picked={audience}
        disabled={disabled}
        onPick={(next) => set({ audience: next, below: true })}
      />
      {audience?.kind === 'unit' ? (
        <Checkbox
          label={C.below}
          checked={below}
          disabled={disabled}
          onChange={(next) => set({ below: next })}
        />
      ) : null}
    </>
  );
}

function Who(props: WhoProps): JSX.Element {
  const { draft, disabled, set } = props;
  return (
    <>
      <RadioGroup
        label={C.who}
        options={WHO}
        value={draft.who}
        disabled={disabled}
        onChange={(value) => set({ who: value as Draft['who'] })}
      />
      {draft.who === 'person' ? (
        <PersonPicker
          label={C.pickPerson}
          picked={draft.person}
          onPick={(person) => set({ person })}
        />
      ) : null}
      {draft.who === 'audience' ? <AudienceChoice {...props} /> : null}
    </>
  );
}

type OnAssigned = (name: string, created: boolean) => void;

function useAssign(pathId: string, onAssigned: OnAssigned) {
  const [draft, setDraft] = useState(START);
  const [tried, setTried] = useState(false);
  const chosen = chosenOf(draft);
  const due = dueOf(draft.due);
  const { failed, clear, ...saving } = useSave<AssignPathResult>(
    () => assignPathAction(pathId, { target: chosen?.target, due }),
    (result) => {
      if (result.kind !== 'assigned') {
        return false;
      }
      onAssigned(chosen?.name ?? '', result.created);
      return true;
    },
  );
  const refused = failed && failed.kind !== 'assigned' ? saveFailed(failed) : null;
  return {
    ...saving,
    draft,
    set: (change: Partial<Draft>) => {
      clear();
      setDraft((now) => ({ ...now, ...change }));
    },
    wrongDue: tried && due === null,
    problem: tried && chosen === null ? C.nobody : refused,
    submit: () => {
      setTried(true);
      if (chosen !== null && due !== null) {
        void saving.save();
      }
    },
  };
}

export interface AssignPathProps {
  pathId: string;
  onAssigned: OnAssigned;
  onClose: () => void;
}

/** Gives the path to someone, with the due date it has for them. */
export function AssignPath({ pathId, onAssigned, onClose }: AssignPathProps): JSX.Element {
  const { draft, set, saving, problem, wrongDue, submit, leave } = useAssign(pathId, onAssigned);
  return (
    <SaveDialog
      title={C.heading}
      saveLabel={C.save}
      savingLabel={C.saving}
      saving={saving}
      problem={problem}
      onSave={submit}
      onClose={() => {
        leave();
        onClose();
      }}
    >
      <Who draft={draft} disabled={saving} set={set} />
      <DueFields
        draft={draft.due}
        wrong={wrongDue}
        disabled={saving}
        onChange={(due) => set({ due })}
      />
    </SaveDialog>
  );
}
