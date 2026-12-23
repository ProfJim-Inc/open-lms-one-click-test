'use client';

import type { OrgUnit } from '@open-lms/contracts';
import { useRef, useState } from 'react';
import { changeUnitAction } from '../_actions/actions';
import type { UnitAction, UnitReason } from '../_actions/rules';
import { resultCopy, type ShownResult } from '../_copy/changes';
import { useOrgTree } from '../_tree/TreeProvider';

export interface UnitChange {
  busy: boolean;
  /** Why the last change was not made, or null. */
  error: string | null;
  /** The reason the API gave for refusing the last change, or null. */
  refused: UnitReason | null;
  run: (action: UnitAction) => Promise<void>;
  clear: () => void;
}

async function send(action: UnitAction): Promise<ShownResult> {
  try {
    return await changeUnitAction(action);
  } catch {
    return { kind: 'not_sent' };
  }
}

/**
 * Sends one change at a time. `onDone` gets the unit after it, or null after a delete. When the
 * unit is gone there is nothing left to change, so the dialog is closed.
 */
export function useUnitChange(
  onDone: (unit: OrgUnit | null) => void,
  close: () => void,
): UnitChange {
  const tree = useOrgTree();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState<UnitReason | null>(null);
  const sending = useRef(false);

  const run = async (action: UnitAction): Promise<void> => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setBusy(true);
    setError(null);
    const result = await send(action);
    sending.current = false;
    setBusy(false);
    const problem = resultCopy(result);
    setError(problem);
    setRefused(result.kind === 'refused' ? result.refusal.reason : null);
    if (result.kind === 'done') {
      onDone(result.unit);
    } else if (result.kind === 'gone' && action.kind !== 'create') {
      close();
      tree.dispatch({ type: 'deleted', id: action.id });
      tree.announce(problem ?? '');
      tree.focusTree();
    }
  };
  const clear = (): void => {
    setError(null);
    setRefused(null);
  };
  return { busy, error, refused, run, clear };
}
