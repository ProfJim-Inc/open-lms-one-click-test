'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { changeUnitRoleAction } from '../_actions/actions';
import type { UnitRoleChange, UnitRoleResult } from '../_actions/unit-role';
import { unitChangeDone, unitResultCopy } from '../_copy/units';

export interface UnitAnswer {
  /** Whose change it was: the person's id. */
  userId: string;
  text: string;
  done: boolean;
}

export interface UnitChanges {
  /** The person whose change is on its way; while set, nothing else is sent. */
  pending: string | null;
  answer: UnitAnswer | null;
  run: (userId: string, name: string, change: UnitRoleChange) => Promise<boolean>;
}

const NOT_SENT: UnitRoleResult = { kind: 'unreachable' };

async function send(unitId: string, userId: string, change: UnitRoleChange) {
  try {
    return await changeUnitRoleAction(unitId, userId, change);
  } catch {
    return NOT_SENT;
  }
}

/** One change of a manager over this unit at a time, and how the last one ended. */
export function useUnitChange(unitId: string): UnitChanges {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState<string | null>(null);
  const [answer, setAnswer] = useState<UnitAnswer | null>(null);
  const run = async (userId: string, name: string, change: UnitRoleChange): Promise<boolean> => {
    // A second click lands before the render that disables the control.
    if (busy.current) {
      return false;
    }
    busy.current = true;
    setPending(userId);
    setAnswer(null);
    const result = await send(unitId, userId, change);
    busy.current = false;
    setPending(null);
    const done = unitChangeDone(result);
    setAnswer({ userId, text: unitResultCopy(result, name), done });
    if (done || result.kind === 'signed_out' || result.kind === 'gone') {
      router.refresh();
    }
    return done;
  };
  return { pending, answer, run };
}
