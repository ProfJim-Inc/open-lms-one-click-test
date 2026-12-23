'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { changeMemberAction } from '../_actions/actions';
import type { MemberChange } from '../_actions/member';
import { memberChangeDone, memberResultCopy, type ShownMemberResult } from '../_copy/members';
import { useOrgTree } from '../_tree/TreeProvider';

export interface MemberAnswer {
  text: string;
  /** True when the change was made, so the answer is good news. */
  done: boolean;
  /** No clear answer came, so the page offers to show things as they are now. */
  unsure: boolean;
}

/**
 * What a change left behind: `read_again`, the change was made or the person was gone, so the
 * people were read again; `try_again`, nothing was changed and the same change may work later.
 */
export type MemberOutcome = 'read_again' | 'try_again' | 'ended';

export interface MemberChanges {
  /** True while a change is on its way; nothing else is sent meanwhile. */
  busy: boolean;
  /** How the last change ended, or null. */
  answer: MemberAnswer | null;
  /** Resolves to null when it was not sent, because another change is on its way. */
  run: (
    person: { id: string; name: string },
    change: MemberChange,
  ) => Promise<MemberOutcome | null>;
  /** Reads the people and the unit again, and takes the last answer away. */
  reload: () => void;
}

async function send(unitId: string, userId: string, change: MemberChange) {
  try {
    return await changeMemberAction(unitId, userId, change);
  } catch {
    return { kind: 'not_sent' } as const;
  }
}

function outcomeOf(result: ShownMemberResult): MemberOutcome {
  if (memberChangeDone(result) || result.kind === 'gone') {
    return 'read_again';
  }
  return result.kind === 'not_sent' || result.kind === 'not_placed' ? 'try_again' : 'ended';
}

/**
 * Places people in one unit and removes them, one change at a time. `again` reads the unit's
 * people again; the unit's new count goes to the tree, which holds its own copy of the unit.
 */
export function useMemberChange(unitId: string, again: () => void): MemberChanges {
  const tree = useOrgTree();
  const router = useRouter();
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<MemberAnswer | null>(null);

  const run: MemberChanges['run'] = async ({ id, name }, change) => {
    // A second click lands before the render that disables the control.
    if (sending.current) {
      return null;
    }
    sending.current = true;
    setBusy(true);
    setAnswer(null);
    const result = await send(unitId, id, change);
    sending.current = false;
    setBusy(false);
    const outcome = outcomeOf(result);
    setAnswer({
      text: memberResultCopy(result, name),
      done: memberChangeDone(result),
      unsure: result.kind === 'unreachable',
    });
    if (outcome === 'read_again') {
      again();
    }
    if ('unit' in result && result.unit) {
      tree.dispatch({ type: 'saved', unit: result.unit });
    }
    return outcome;
  };
  const reload = (): void => {
    setAnswer(null);
    again();
    router.refresh();
  };
  return { busy, answer, run, reload };
}
