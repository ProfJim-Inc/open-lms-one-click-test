'use client';

import { useState, type JSX } from 'react';
import { changeDueAction } from '../_actions/actions';
import type { ChangeDueResult } from '../_actions/paths';
import { changeTitle, COPY as C, saveFailed } from './copy';
import { DueFields } from './DueFields';
import { draftOf, dueOf, type AssignmentRow, type DueDraft } from './model';
import { SaveDialog } from './SaveDialog';
import { useSave } from './useSave';

export interface ChangeDueProps {
  pathId: string;
  row: AssignmentRow;
  onChanged: (name: string) => void;
  onClose: () => void;
}

function useChangeDue({ pathId, row, onChanged }: Omit<ChangeDueProps, 'onClose'>) {
  const [draft, setDraft] = useState(() => draftOf(row.due));
  const [tried, setTried] = useState(false);
  const due = dueOf(draft);
  const { failed, clear, ...saving } = useSave<ChangeDueResult>(
    () => changeDueAction(pathId, row.id, due),
    (result) => {
      if (result.kind !== 'done') {
        return false;
      }
      onChanged(row.name);
      return true;
    },
  );
  return {
    ...saving,
    draft,
    wrong: tried && due === null,
    problem: failed && failed.kind !== 'done' ? saveFailed(failed) : null,
    change: (next: DueDraft) => {
      clear();
      setDraft(next);
    },
    submit: () => {
      setTried(true);
      if (due !== null) {
        void saving.save();
      }
    },
  };
}

/** Another due date for everyone one assignment covers. */
export function ChangeDue({ onClose, ...rest }: ChangeDueProps): JSX.Element {
  const { draft, wrong, saving, problem, change, submit, leave } = useChangeDue(rest);
  return (
    <SaveDialog
      title={changeTitle(rest.row.name)}
      description={C.changeNote}
      saveLabel={C.changeSave}
      savingLabel={C.changing}
      saving={saving}
      problem={problem}
      onSave={submit}
      onClose={() => {
        leave();
        onClose();
      }}
    >
      <DueFields draft={draft} wrong={wrong} disabled={saving} onChange={change} />
    </SaveDialog>
  );
}
